import * as React from "react";
import { 
  BookOpen, LayoutDashboard, Users, 
  Database, Settings, ShieldCheck, 
  Upload, Sparkles, Activity, Cpu, RefreshCw, Newspaper, CloudUpload,
  Trophy, ChevronDown, Trash2,
  FileCode, Archive, LogOut, FileSpreadsheet, Home, Bot, ShieldAlert,
  ArchiveRestore, Stethoscope, BarChart3, Layers, Wrench,
  CreditCard, Crown, Bell, Mail, Megaphone,
  Sliders, RotateCcw, Image as ImageIcon, HelpCircle, PenLine,
  Tag, ArrowDownLeft, Zap, TrendingUp, CheckCircle2
} from "lucide-react";
import { Subject, Chapter, Topic, SubTopic, Question, UserQuestionsStore, UserProfile } from "../types";
import { ConfirmDialog } from "./admin/ConfirmDialog";
import {
  deleteSubject,
  deleteChapter,
  deleteTopic,
  deleteSubTopic,
  editSubject,
  editChapter,
  editTopic,
  editSubTopic,
  saveUserQuestionsStore,
  loadUserQuestionsStore,
  editQuestionInStore,
} from "../utils/questionsStorage";
import { AdminSectionLoader } from "./admin/AdminSkeletonLoaders";
import { AdminThemeToggle, type AdminThemeMode } from "./admin/AdminThemeToggle";
import { AnimatePresence, motion } from "motion/react";
import { motionTokens, safeEnterExit, springs } from "../lib/motion-tokens";
import { AdminSegmentedControl } from "./admin/AdminSegmentedControl";
import type { SyncProgressState } from "./admin/SyncProgressModal";
import type { MonetizationTabId } from "./admin/monetization/MonetizationHub";
import { clearUserProfile } from "../utils/userProfileStorage";
import { useBackHandler } from "../hooks/useBackHandler";
import { 
  getStaffRole, 
  isSuperAdminRole,
  hasPermission,
  canCreateQuestions,
  canDeleteQuestions,
  canEditCurriculum,
  canManageSystemSettings,
  canAccessDatabase,
  canManageStaff
} from "../utils/rbac";
import { getCombinedSubjects, getCombinedChapters, getCombinedQuestions } from "../utils/questionsStorage";
import { loadLocalPYQPapers } from "../utils/pyqStorage";
import { loadLocalLiveTests } from "../utils/liveTestStorage";
import { triggerAdminToast } from "../utils/adminToast";
import { supabase } from "../lib/supabase";
import { AdminQuotaAlert } from "./admin/AdminQuotaAlert";
import {
  AdminNavigationMenu,
  type AdminMenuPillarItem,
  type AdminNavigationDestination,
} from "./admin/AdminNavigationMenu";

// Resilient lazy loader helper for admin subcomponents compatible with React 19
function adminSafeLazy<T extends React.ComponentType<any>>(
  importFn: () => Promise<any>,
  exportName?: string
): T {
  return React.lazy(() =>
    importFn().then((mod) => {
      const component = exportName ? mod[exportName] || mod.default : mod.default || Object.values(mod)[0];
      if (!component) {
        throw new Error(`Admin subcomponent '${exportName || "default"}' not found`);
      }
      return { default: component };
    })
  ) as unknown as T;
}

// Lazy Loaded Admin Modules
const AdminDashboardSection = adminSafeLazy<any>(() => import("./admin/AdminDashboardSection"), "AdminDashboardSection");
const AdminAnalyticsDashboard = adminSafeLazy<any>(() => import("./admin/AdminAnalyticsDashboard"), "AdminAnalyticsDashboard");
const AdminSyllabusSection = adminSafeLazy<any>(() => import("./admin/AdminSyllabusSection"), "AdminSyllabusSection");
// Exam News/Articles are now managed in the separate `dishapyq-website` repository.
const AdminBannerManagementSection = adminSafeLazy<any>(() => import("./admin/AdminBannerManagementSection"), "AdminBannerManagementSection");
const AdminMessagesSection = adminSafeLazy<any>(() => import("./admin/AdminMessagesSection"), "AdminMessagesSection");
const AdminNotificationsPage = adminSafeLazy<any>(() => import("./admin/notifications/AdminNotificationsPage"), "AdminNotificationsPage");
const DishaAIDashboard = adminSafeLazy<any>(() => import("./admin/DishaAIDashboard"), "DishaAIDashboard");
const AIApiManagementSection = adminSafeLazy<any>(() => import("./admin/AIApiManagementSection"), "AIApiManagementSection");
const BackupRestoreSection = adminSafeLazy<any>(() => import("./admin/BackupRestoreSection"), "BackupRestoreSection");
const AdminAdMobControlSection = adminSafeLazy<any>(() => import("./admin/AdminAdMobControlSection"), "AdminAdMobControlSection");
const AppStatusControlPage = adminSafeLazy<any>(() => import("./admin/appControl/AppStatusControlPage"), "AppStatusControlPage");
const ModulesControlPage = adminSafeLazy<any>(() => import("./admin/appControl/ModulesControlPage"), "ModulesControlPage");
const UpdatesRollbackPage = adminSafeLazy<any>(() => import("./admin/appControl/UpdatesRollbackPage"), "UpdatesRollbackPage");
const SyncProgressModal = adminSafeLazy<any>(() => import("./admin/SyncProgressModal"), "SyncProgressModal");
const SyncConfirmationModal = adminSafeLazy<any>(() => import("./admin/SyncConfirmationModal"), "SyncConfirmationModal");
const ExcelCsvQuestionImporter = adminSafeLazy<any>(() => import("./admin/ExcelCsvQuestionImporter"), "ExcelCsvQuestionImporter");
const BulkQuestionDeleteModal = adminSafeLazy<any>(() => import("./admin/BulkQuestionDeleteModal"), "BulkQuestionDeleteModal");
const QuestionReportDesk = adminSafeLazy<any>(() => import("./admin/QuestionReportDesk"), "QuestionReportDesk");
const DuplicateQuestionsHubModal = adminSafeLazy<any>(() => import("./admin/DuplicateQuestionsHubModal"), "DuplicateQuestionsHubModal");
const QuestionRecycleBinModal = adminSafeLazy<any>(() => import("./admin/QuestionRecycleBinModal"), "QuestionRecycleBinModal");
const StaffManagementSection = adminSafeLazy<any>(() => import("./admin/StaffManagementSection"), "StaffManagementSection");
const QuestionHealthAuditor = adminSafeLazy<any>(() => import("./admin/QuestionHealthAuditor"), "QuestionHealthAuditor");
const StudentCrmHub = adminSafeLazy<any>(() => import("./admin/crm/StudentCrmHub"), "StudentCrmHub");
const PlanManagementDashboard = adminSafeLazy<any>(() => import("./admin/planManagement/PlanManagementDashboard"), "PlanManagementDashboard");
const MonetizationHub = adminSafeLazy<any>(() => import("./admin/monetization/MonetizationHub"), "MonetizationHub");
const AdminTestManagementSection = adminSafeLazy<any>(() => import("./admin/tests/AdminTestManagementSection"), "AdminTestManagementSection");
const InlineQuestionBankExplorer = adminSafeLazy<any>(() => import("./admin/InlineQuestionBankExplorer"), "InlineQuestionBankExplorer");

interface AdminTabProps {
  /** Master theme from App settings (single source of truth). Optional for tests/standalone mounts. */
  themeMode?: AdminThemeMode;
  onCycleTheme?: () => void;
  onSetThemeMode?: (mode: AdminThemeMode) => void;
  userProfile: UserProfile | null;
  subjects?: Subject[];
  chapters: Chapter[];
  questionsStore: UserQuestionsStore;
  onStoreUpdated?: (updatedStore: UserQuestionsStore) => void;
  onSyncToCloud?: () => Promise<void>;
  onShowAddSubject: () => void;
  onShowAddChapter: (subjectId?: string) => void;
  onShowAddTopic: (subjectId?: string, chapterId?: string) => void;
  onShowAddSubTopic?: (subjectId?: string, chapterId?: string, topicId?: string) => void;
  onShowManageSyllabus: () => void;
  onShowAddQuestions: (chapterId?: string, topicId?: string, subjectId?: string, initialMethod?: "json" | "file" | "paste" | "manual", subtopicId?: string) => void;
  onShowAIImport?: () => void;
  onShowHTMLImport?: () => void;
  onShowManageExamCategories: () => void;
  onExitAdmin?: () => void;
  onDeleteSubject?: (subjectId: string) => Promise<void>;
  onDeleteChapter?: (chapterId: string) => Promise<void>;
  onDeleteSubTopic?: (subTopicId: string) => Promise<void>;
  onEditSubTopic?: (subTopic: SubTopic) => Promise<void> | void;
  onBulkDeleteQuestions?: (questionIds: string[]) => Promise<void> | void;
  onEditQuestion?: (updatedQuestion: Question) => void;
  onDeleteQuestion?: (questionId: string) => void;
  onBulkMoveQuestions?: (questionIds: string[], targetChapterId: string, targetTopicId: string, targetSubTopicId?: string) => Promise<void> | void;
  onLogout?: () => void;
}

export type AdminPillar =
  | "dashboard"
  | "academic"
  | "tests"
  | "students"
  | "comms"
  | "revenue"
  | "app_control"
  | "system";

type CommsTabId = "banners" | "notifications" | "inbox";
type RevenueTabId = MonetizationTabId | "plans";
type AppControlTabId = "status" | "modules" | "updates";
type SystemTabId = "ai" | "admob" | "staff" | "backup";

function resolvePillarAndSubTab(input: string | null): { pillar: AdminPillar; subTab?: string } {
  if (!input) return { pillar: "dashboard", subTab: "overview" };
  const raw = input.toLowerCase().trim();

  switch (raw) {
    case "syllabus":
      return { pillar: "academic", subTab: "syllabus" };
    case "questions":
      return { pillar: "academic", subTab: "questions" };
    case "import":
      return { pillar: "academic", subTab: "import" };
    case "content-health":
    case "health":
      return { pillar: "academic", subTab: "qa" };
    case "reports":
    case "doubts":
      return { pillar: "academic", subTab: "doubts" };
    case "tests":
    case "mocks":
      return { pillar: "tests" };
    case "users":
    case "students":
      return { pillar: "students" };
    case "content":
    case "news":
    case "articles":
      return { pillar: "comms", subTab: "banners" };
    case "banners":
      return { pillar: "comms", subTab: "banners" };
    case "notifications":
    case "alerts":
    case "broadcast":
    case "push":
    case "app_notifications":
      return { pillar: "comms", subTab: "notifications" };
    case "messages":
    case "inbox":
      return { pillar: "comms", subTab: "inbox" };
    case "editorial":
      return { pillar: "comms", subTab: "banners" };
    case "revenue":
    case "vip":
    case "premium":
    case "payments":
    case "payment":
    case "orders":
      return { pillar: "revenue", subTab: "overview" };
    case "plans":
      return { pillar: "revenue", subTab: "plans" };
    case "app_control":
    case "app_status":
    case "app_layout":
    case "app_limits":
      return { pillar: "app_control", subTab: "status" };
    case "app_modules":
      return { pillar: "app_control", subTab: "modules" };
    case "app_updates":
      return { pillar: "app_control", subTab: "updates" };
    case "integrations":
    case "ai":
    case "tokens":
      return { pillar: "system", subTab: "ai" };
    case "ads":
    case "admob":
    case "settings":
    case "features":
    case "supabase":
    case "database":
      return { pillar: "system", subTab: "admob" };
    case "staff":
    case "team":
      return { pillar: "system", subTab: "staff" };
    case "backup":
    case "backups":
      return { pillar: "system", subTab: "backup" };
    case "dashboard":
    case "academic":
    case "comms":
    case "system":
      return { pillar: raw as AdminPillar };
    default:
      return { pillar: "dashboard", subTab: "overview" };
  }
}

export const AdminTab: React.FC<AdminTabProps> = (props) => {
  const initialNav = React.useMemo(() => {
    if (typeof window !== "undefined") {
      const searchParams = new URLSearchParams(window.location.search);
      const sec = searchParams.get("section");
      if (sec) return resolvePillarAndSubTab(sec);
      const p = window.location.pathname;
      const h = window.location.hash;
      if (p.includes("/admin/database") || h.includes("#admin/database") || p.includes("/admin/supabase") || h.includes("#admin/supabase")) {
        return { pillar: "system" as AdminPillar, subTab: "admob" };
      }
      if (p.includes("/admin/news") || h.includes("#admin/news") || p.includes("/admin/articles") || h.includes("#admin/articles")) {
        return { pillar: "comms" as AdminPillar, subTab: "banners" };
      }
      if (p.includes("/admin/content-health") || h.includes("#admin/content-health")) {
        return { pillar: "academic" as AdminPillar, subTab: "qa" };
      }
      if (p.includes("/admin/syllabus") || h.includes("#admin/syllabus")) {
        return { pillar: "academic" as AdminPillar, subTab: "syllabus" };
      }
      if (p.includes("/admin/notifications") || h.includes("#admin/notifications")) {
        return { pillar: "comms" as AdminPillar, subTab: "notifications" };
      }
    }
    return { pillar: "dashboard" as AdminPillar, subTab: "overview" };
  }, []);

  const [activePillar, setActivePillar] = React.useState<AdminPillar>(initialNav.pillar);

  // Flat 1-level subtabs per pillar
  const [subTabDashboard, setSubTabDashboard] = React.useState<"overview" | "analytics">(
    initialNav.pillar === "dashboard" && initialNav.subTab === "analytics" ? "analytics" : "overview"
  );
  const [subTabAcademic, setSubTabAcademic] = React.useState<"syllabus" | "questions" | "import" | "qa" | "doubts">(
    initialNav.pillar === "academic" && initialNav.subTab ? (initialNav.subTab as any) : "syllabus"
  );
  const [subTabComms, setSubTabComms] = React.useState<CommsTabId>(
    initialNav.pillar === "comms" && initialNav.subTab && initialNav.subTab !== "articles" ? (initialNav.subTab as CommsTabId) : "banners"
  );
  const [subTabNotifications, setSubTabNotifications] = React.useState<"send" | "history">("send");
  const [subTabRevenue, setSubTabRevenue] = React.useState<RevenueTabId>(
    initialNav.pillar === "revenue" && initialNav.subTab ? (initialNav.subTab as RevenueTabId) : "overview"
  );
  const [subTabAppControl, setSubTabAppControl] = React.useState<AppControlTabId>(
    initialNav.pillar === "app_control" && initialNav.subTab ? (initialNav.subTab as AppControlTabId) : "status"
  );
  const [subTabSystem, setSubTabSystem] = React.useState<SystemTabId>(
    initialNav.pillar === "system" && initialNav.subTab ? (initialNav.subTab as SystemTabId) : "admob"
  );
  const [subTabAI, setSubTabAI] = React.useState<"tokens" | "keys">("tokens");

  // Layout & Theme State
  // App settings are the single source of truth (darkMode + amoledBlack).
  // The local fallback below only applies when AdminTab is mounted without
  // theme props (tests / standalone), never overriding App state.
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(false);
  const [isHeaderScrolled, setIsHeaderScrolled] = React.useState(false);
  const [fallbackIsDark, setFallbackIsDark] = React.useState(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("disha_theme");
        if (saved === "dark" || saved === "light") {
          return saved === "dark";
        }
      } catch {}
    }
    if (typeof document !== "undefined") {
      return document.documentElement.classList.contains("dark");
    }
    return false;
  });

  const effectiveThemeMode: AdminThemeMode =
    props.themeMode ?? (fallbackIsDark ? "dark" : "light");
  const isDark = effectiveThemeMode !== "light";

  const toggleTheme = () => {
    if (props.onCycleTheme) {
      props.onCycleTheme();
      return;
    }
    if (typeof document !== "undefined") {
      const next = !document.documentElement.classList.contains("dark");
      document.documentElement.classList.toggle("dark", next);
      document.documentElement.classList.remove("amoled-black");
      try {
        localStorage.setItem("disha_theme", next ? "dark" : "light");
      } catch {}
      setFallbackIsDark(next);
    }
  };

  // Modals
  const [showExcelCsvImporter, setShowExcelCsvImporter] = React.useState(false);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = React.useState(false);
  const [showRecycleBinModal, setShowRecycleBinModal] = React.useState(false);
  const [showDuplicateHubModal, setShowDuplicateHubModal] = React.useState(false);
  const [selectedCrmStudentId, setSelectedCrmStudentId] = React.useState<string | null>(null);
  const [isAdminMenuOpen, setIsAdminMenuOpen] = React.useState(false);
  const adminMenuRef = React.useRef<HTMLDivElement>(null);

  useBackHandler(activePillar !== "dashboard", () => handleSelectPillar("dashboard"));
  useBackHandler(isSidebarOpen, () => setIsSidebarOpen(false));
  useBackHandler(isAdminMenuOpen, () => setIsAdminMenuOpen(false));
  useBackHandler(showExcelCsvImporter, () => setShowExcelCsvImporter(false));
  useBackHandler(showBulkDeleteModal, () => setShowBulkDeleteModal(false));
  useBackHandler(showRecycleBinModal, () => setShowRecycleBinModal(false));
  useBackHandler(showDuplicateHubModal, () => setShowDuplicateHubModal(false));

  const [cloudAuthState, setCloudAuthState] = React.useState<{
    checked: boolean;
    hasActiveSession: boolean;
    userEmail: string | null;
  }>({ checked: false, hasActiveSession: false, userEmail: null });

  const [syllabusViewTab, setSyllabusViewTab] = React.useState<"tree" | "subjects" | "chapters" | "topics" | "subtopics">("tree");
  const [deleteConfirmTarget, setDeleteConfirmTarget] = React.useState<{
    type: "subject" | "chapter" | "topic" | "subtopic";
    id: string;
    title: string;
    chapterId?: string;
    topicId?: string;
  } | null>(null);
  const [isDeletingCloud, setIsDeletingCloud] = React.useState(false);
  const [showConfirm, setShowConfirm] = React.useState(false);
  const [syncProgress, setSyncProgress] = React.useState<SyncProgressState | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = React.useState<number>(0);
  const [r2PublishState, setR2PublishState] = React.useState<{
    status: "idle" | "publishing" | "success" | "error";
    message?: string;
  }>({ status: "idle" });
  const [showR2Toast, setShowR2Toast] = React.useState(false);
  const r2ToastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const r2ResetTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (r2ToastTimerRef.current) clearTimeout(r2ToastTimerRef.current);
      if (r2ResetTimerRef.current) clearTimeout(r2ResetTimerRef.current);
    };
  }, []);

  const handlePublishToR2 = React.useCallback(async () => {
    if (r2PublishState.status === "publishing") return;
    if (r2ToastTimerRef.current) clearTimeout(r2ToastTimerRef.current);
    if (r2ResetTimerRef.current) clearTimeout(r2ResetTimerRef.current);
    setShowR2Toast(false);
    setR2PublishState({ status: "publishing" });
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        setR2PublishState({ status: "error", message: "Please sign in as admin first." });
        return;
      }
      const isNative =
        typeof window !== "undefined" &&
        (window as any).Capacitor?.isNativePlatform?.() === true;
      const endpoint = isNative
        ? "https://app.dishapyq.online/api/publish-r2"
        : "/api/publish-r2";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ force: false }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload?.ok) {
        setR2PublishState({
          status: "error",
          message: payload?.error || `Failed (HTTP ${res.status})`,
        });
        return;
      }
      setR2PublishState({
        status: "success",
        message:
          payload?.message ||
          "R2 publish started! Verified questions will be live in 2–5 min.",
      });
      setShowR2Toast(true);
      r2ToastTimerRef.current = setTimeout(() => setShowR2Toast(false), 2000);
      r2ResetTimerRef.current = setTimeout(() => setR2PublishState({ status: "idle" }), 2000);
    } catch (err: any) {
      setR2PublishState({
        status: "error",
        message: err?.message || "Network error triggering R2 publish",
      });
    }
  }, [r2PublishState.status]);

  React.useEffect(() => {
    let active = true;
    const refreshPendingCount = () => {
      import("../utils/supabaseSyncService")
        .then(({ getPendingCloudSyncCount }) => getPendingCloudSyncCount(props.questionsStore))
        .then((cnt) => {
          if (active) setPendingSyncCount(cnt);
        })
        .catch(() => {});
    };
    refreshPendingCount();
    // Retry any locally-pending MCQ imports (offline/weak-network cloud syncs)
    // on mount, on `online` / tab refocus, AND on an adaptive background timer
    // whenever pending items remain (even when navigator.onLine stays true on weak 2G/3G).
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let consecutiveFailures = 0;

    const scheduleRetry = (hasPending: boolean) => {
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (!active || !hasPending) return;
      const delayMs = consecutiveFailures >= 2 ? 30_000 : 15_000;
      retryTimer = setTimeout(() => {
        if (!active) return;
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          scheduleRetry(true);
          return;
        }
        retryPendingSync();
      }, delayMs);
    };

    const retryPendingSync = () => {
      import("../lib/mcqImport/commit")
        .then(({ flushPendingQuestionSync }) => flushPendingQuestionSync())
        .then((res) => {
          if (!active) return;
          if (res.synced > 0) consecutiveFailures = 0;
          else if (res.failed > 0) consecutiveFailures += 1;
          refreshPendingCount();
          scheduleRetry(res.failed > 0);
        })
        .catch(() => {
          if (active) {
            consecutiveFailures += 1;
            scheduleRetry(true);
          }
        });
    };

    const handleVisibility = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        retryPendingSync();
      }
    };

    retryPendingSync();
    window.addEventListener("online", retryPendingSync);
    window.addEventListener("disha_cloud_sync_completed", refreshPendingCount);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      window.removeEventListener("online", retryPendingSync);
      window.removeEventListener("disha_cloud_sync_completed", refreshPendingCount);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [props.questionsStore]);

  React.useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (mounted) {
        setCloudAuthState({
          checked: true,
          hasActiveSession: Boolean(session?.user),
          userEmail: session?.user?.email || null,
        });
      }
    }).catch(() => {
      if (mounted) setCloudAuthState({ checked: true, hasActiveSession: false, userEmail: null });
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        setCloudAuthState({
          checked: true,
          hasActiveSession: Boolean(session?.user),
          userEmail: session?.user?.email || null,
        });
      }
    });

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (adminMenuRef.current && !adminMenuRef.current.contains(event.target as Node)) {
        setIsAdminMenuOpen(false);
      }
    };
    if (isAdminMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isAdminMenuOpen]);

  // Data Calculations
  const combinedSubjectsList = React.useMemo(() => {
    return props.subjects && props.subjects.length > 0
      ? props.subjects
      : getCombinedSubjects(props.questionsStore);
  }, [props.subjects, props.questionsStore]);

  const combinedChaptersList = React.useMemo(() => {
    return props.chapters && props.chapters.length > 0
      ? props.chapters
      : getCombinedChapters(props.questionsStore);
  }, [props.chapters, props.questionsStore]);

  const totalQuestionsCount = React.useMemo(() => {
    return combinedChaptersList.reduce((acc, ch) => {
      return acc + (ch.topics || []).reduce((tAcc, t) => tAcc + (t.questions || []).length, 0);
    }, 0);
  }, [combinedChaptersList]);

  const subjectStatsMap = React.useMemo(() => {
    const map = new Map<string, { chapterCount: number; questionCount: number }>();
    combinedChaptersList.forEach((ch) => {
      const subId = ch.subjectId || "";
      const qCount = (ch.topics || []).reduce((tAcc, t) => tAcc + (t.questions || []).length, 0);
      const prev = map.get(subId) || { chapterCount: 0, questionCount: 0 };
      map.set(subId, {
        chapterCount: prev.chapterCount + 1,
        questionCount: prev.questionCount + qCount,
      });
    });
    return map;
  }, [combinedChaptersList]);

  const testsStats = React.useMemo(() => {
    let lt: any[] = [];
    let pyq: any[] = [];
    let pyqQCount = 0;
    try { lt = loadLocalLiveTests(); } catch {}
    try {
      pyq = loadLocalPYQPapers();
      pyqQCount = pyq.reduce((acc, p) => acc + (p.questions?.length || 0), 0);
    } catch {}

    const now = new Date();
    const liveActiveCount = lt.filter((t) => {
      if (!t.isActive) return false;
      const start = new Date(t.startTime);
      const end = new Date(t.endTime);
      return now >= start && now <= end;
    }).length;

    return {
      liveTestsTotal: lt.length,
      liveActiveCount,
      pyqTotal: pyq.length,
      pyqQuestionsTotal: pyqQCount,
    };
  }, [activePillar]);

  const staffRole = React.useMemo(() => getStaffRole(props.userProfile), [props.userProfile]);
  const isSuperAdmin = React.useMemo(() => isSuperAdminRole(props.userProfile), [props.userProfile]);

  const rbacPermissions = React.useMemo(() => {
    const p = props.userProfile;
    if (!p) {
      return {
        canViewAcademic: false,
        canCreateQ: false,
        canDeleteQ: false,
        canSyncCloud: false,
        canViewTests: false,
        canViewContent: false,
        canViewUsers: false,
        canViewSupport: false,
        canSendBroadcasts: false,
        canViewComms: false,
        canViewRevenue: false,
        canViewAI: false,
        canManageAIKeys: false,
        canViewAppSettings: false,
        canEditAppSettings: false,
        canViewStaffSection: false,
        canViewBackups: false,
        canViewSystem: false,
      };
    }

    const canCreateQ = isSuperAdmin || canCreateQuestions(p);
    const canDeleteQ = isSuperAdmin || canDeleteQuestions(p);
    const canViewContent = isSuperAdmin || hasPermission(p, "content", "view");
    const canViewUsers = isSuperAdmin || hasPermission(p, "users", "view");
    const canViewSupport = isSuperAdmin || hasPermission(p, "support", "view");
    const canSendBroadcasts =
      isSuperAdmin ||
      staffRole === "admin" ||
      staffRole === "content_manager" ||
      hasPermission(p, "support", "manage");
    const canViewAI =
      isSuperAdmin ||
      staffRole === "admin" ||
      staffRole === "readonly_analyst" ||
      canManageSystemSettings(p);
    const canViewAppSettings = isSuperAdmin || staffRole === "admin" || hasPermission(p, "system_settings", "view");
    const canEditAppSettings = isSuperAdmin || staffRole === "admin" || canManageSystemSettings(p);
    const canViewStaffSection = isSuperAdmin || staffRole === "admin" || hasPermission(p, "staff", "view") || canManageStaff(p);
    const canViewBackups = isSuperAdmin || canAccessDatabase(p);

    return {
      canViewAcademic:
        isSuperAdmin ||
        hasPermission(p, "curriculum", "view") ||
        hasPermission(p, "questions", "view") ||
        hasPermission(p, "question_approval", "view"),
      canCreateQ,
      canDeleteQ,
      canSyncCloud: isSuperAdmin || canEditCurriculum(p) || canCreateQ || canDeleteQ,
      canViewTests: isSuperAdmin || hasPermission(p, "tests", "view"),
      canViewContent,
      canViewUsers,
      canViewSupport,
      canSendBroadcasts,
      canViewComms: canViewContent || canSendBroadcasts || canViewSupport,
      canViewRevenue: isSuperAdmin || staffRole === "admin" || staffRole === "finance_manager",
      canViewAI,
      canManageAIKeys: isSuperAdmin || staffRole === "admin" || canManageSystemSettings(p),
      canViewAppSettings,
      canEditAppSettings,
      canViewStaffSection,
      canViewBackups,
      canViewSystem: canViewAI || canEditAppSettings || canViewStaffSection || canViewBackups,
    };
  }, [props.userProfile, isSuperAdmin, staffRole]);

  // Pre-warm the Students chunk & page-1 directory on idle so tapping Students renders instantly (0ms)
  React.useEffect(() => {
    if (!rbacPermissions.canViewUsers || typeof window === "undefined") return;
    let cancelled = false;
    const warm = () => {
      if (cancelled) return;
      void import("./admin/crm/StudentCrmHub").catch(() => {});
      void import("../services/admin/studentCrmService")
        .then(({ prefetchDefaultStudentDirectory, resolveCrmRole }) => {
          if (cancelled) return;
          prefetchDefaultStudentDirectory(resolveCrmRole(props.userProfile));
        })
        .catch(() => {});
    };
    const ric = (window as any).requestIdleCallback;
    const handle =
      typeof ric === "function"
        ? ric(warm, { timeout: 1200 })
        : window.setTimeout(warm, 500);
    return () => {
      cancelled = true;
      if (typeof ric === "function" && typeof (window as any).cancelIdleCallback === "function") {
        (window as any).cancelIdleCallback(handle);
      } else {
        window.clearTimeout(handle);
      }
    };
  }, [rbacPermissions.canViewUsers, props.userProfile]);

  const handleSelectPillar = (pillar: AdminPillar, subTab?: string) => {
    if (pillar !== "students") {
      setSelectedCrmStudentId(null);
    }
    setActivePillar(pillar);
    if (subTab) {
      if (pillar === "dashboard") setSubTabDashboard(subTab as any);
      if (pillar === "academic") setSubTabAcademic(subTab as any);
      if (pillar === "comms") setSubTabComms(subTab as CommsTabId);
      if (pillar === "revenue") setSubTabRevenue(subTab as RevenueTabId);
      if (pillar === "app_control") setSubTabAppControl(subTab as AppControlTabId);
      if (pillar === "system") setSubTabSystem(subTab as SystemTabId);
    }
    setIsSidebarOpen(false);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("section", pillar);
      window.history.replaceState({}, "", url.toString());
    }
  };

  const handleSelectDestination = (dest: AdminNavigationDestination) => {
    handleSelectPillar(dest.pillar, dest.subTab);
  };

  const handleAdminSignOut = async () => {
    setIsAdminMenuOpen(false);
    setIsSidebarOpen(false);
    try { await supabase.auth.signOut(); } catch {}
    clearUserProfile();
    if (props.onLogout) {
      props.onLogout();
    } else if (typeof window !== "undefined") {
      window.location.href = "/";
    }
  };

  const getSyncCost = () => {
    const isPending = (item: any) => item && item.syncStatus !== "synced" && (item.syncStatus === "pending" || item.isUserAdded === true);
    const customQ = (props.questionsStore?.customQuestions || []).filter(isPending).length;
    const editedQ = Object.keys(props.questionsStore?.editedQuestions || {}).length;
    const deletedQ = props.questionsStore?.deletedQuestionIds?.length || 0;
    const customS = (props.questionsStore?.customSubjects || []).filter(isPending).length;
    const customC = (props.questionsStore?.customChapters || []).filter(isPending).length;
    const customT = (props.questionsStore?.customTopics || []).filter(isPending).length;
    return Math.max(pendingSyncCount, customQ + editedQ + deletedQ + customS + customC + customT);
  };

  const handleSyncInit = () => setShowConfirm(true);

  const handleSyncClick = async () => {
    setShowConfirm(false);
    const initialProgress: SyncProgressState = {
      status: "validating",
      totalRecords: getSyncCost(),
      validRecords: 0,
      invalidRecords: 0,
      existingRecords: 0,
      uploadedRecords: 0,
      updatedRecords: 0,
      skippedRecords: 0,
      failedRecords: 0,
      currentBatch: 0,
      totalBatches: 0,
      progressPercentage: 0,
      currentStatusMessage: "Validating pending local records and preparing Supabase sync...",
      errorDetails: []
    };
    setSyncProgress(initialProgress);

    try {
      const { executeSupabaseBulkSync, getPendingCloudSyncCount } = await import("../utils/supabaseSyncService");
      const report = await executeSupabaseBulkSync(props.questionsStore, (p) => setSyncProgress(p));
      if (report.updatedStore) {
        props.onStoreUpdated?.(report.updatedStore);
      }
      if (props.onSyncToCloud) {
        await props.onSyncToCloud().catch(() => {});
      }
      const remaining = await getPendingCloudSyncCount(report.updatedStore || props.questionsStore);
      setPendingSyncCount(remaining);

      if (report.success) {
        triggerAdminToast(
          "success",
          "Cloud Sync Complete",
          report.totalImported > 0
            ? `Pushed ${report.totalImported} pending record(s) to Supabase!`
            : "All local data is already synchronized with Supabase!"
        );
      } else if (report.errorDetails?.length) {
        triggerAdminToast(
          "error",
          "Cloud Sync Incomplete",
          report.errorDetails[0] || "Some records failed to sync to Supabase."
        );
      }
    } catch (err: any) {
      setSyncProgress({
        status: "error",
        totalRecords: 0,
        validRecords: 0,
        invalidRecords: 0,
        existingRecords: 0,
        uploadedRecords: 0,
        updatedRecords: 0,
        skippedRecords: 0,
        failedRecords: 1,
        currentBatch: 0,
        totalBatches: 0,
        progressPercentage: 0,
        currentStatusMessage: `Sync failed: ${err.message || "Unknown error"}`,
        errorDetails: [err.message || "Unknown error"]
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmTarget) return;
    setIsDeletingCloud(true);
    const { id, title, type } = deleteConfirmTarget;
    try {
      if (type === "subject") {
        if (props.onDeleteSubject) {
          await props.onDeleteSubject(id);
        } else {
          const { deleteSubjectFromSupabase } = await import("../utils/supabaseSyncService");
          const res = await deleteSubjectFromSupabase(id);
          const nextStore = deleteSubject(props.questionsStore, id);
          saveUserQuestionsStore(nextStore);
          props.onStoreUpdated?.(nextStore);
          if (!res.success) throw new Error(res.message);
        }
        triggerAdminToast("delete", "Subject Deleted", `Subject "${title}" has been removed.`);
      } else if (type === "chapter") {
        if (props.onDeleteChapter) {
          await props.onDeleteChapter(id);
        } else {
          const { deleteChapterFromSupabase } = await import("../utils/supabaseSyncService");
          const res = await deleteChapterFromSupabase(id);
          const nextStore = deleteChapter(props.questionsStore, id);
          saveUserQuestionsStore(nextStore);
          props.onStoreUpdated?.(nextStore);
          if (!res.success) throw new Error(res.message);
        }
        triggerAdminToast("delete", "Chapter Deleted", `Chapter "${title}" has been removed.`);
      } else if (type === "topic") {
        try {
          const { deleteTopicFromSupabase } = await import("../utils/supabaseSyncService");
          await deleteTopicFromSupabase(id);
        } catch {}
        const nextStore = deleteTopic(props.questionsStore, id);
        saveUserQuestionsStore(nextStore);
        props.onStoreUpdated?.(nextStore);
        triggerAdminToast("delete", "Topic Deleted", `Topic "${title}" has been removed.`);
      } else if (type === "subtopic") {
        if (props.onDeleteSubTopic) {
          await props.onDeleteSubTopic(id);
        } else {
          try {
            const { deleteSubTopicFromSupabase } = await import("../utils/supabaseSyncService");
            await deleteSubTopicFromSupabase(id);
          } catch {}
          const nextStore = deleteSubTopic(props.questionsStore, id);
          saveUserQuestionsStore(nextStore);
          props.onStoreUpdated?.(nextStore);
          triggerAdminToast(
            "delete",
            "Sub-Topic Deleted",
            `Sub-Topic "${title}" has been removed. Its MCQs remain safely in the parent Topic.`
          );
        }
      }
    } catch (e: any) {
      triggerAdminToast("error", "Delete Failed", e.message || "Could not delete from cloud.");
    } finally {
      setIsDeletingCloud(false);
      setDeleteConfirmTarget(null);
    }
  };

  const handleEditSubject = async (subj: Subject) => {
    const nextStore = editSubject(props.questionsStore, subj);
    saveUserQuestionsStore(nextStore);
    props.onStoreUpdated?.(nextStore);
    try {
      const { saveSubjectToSupabase } = await import("../utils/supabaseSyncService");
      const res = await saveSubjectToSupabase(subj);
      if (!res.cloudSynced) {
        triggerAdminToast("info", "Saved Locally", res.message);
      }
    } catch {}
  };

  const handleEditChapter = async (chap: Chapter) => {
    const nextStore = editChapter(props.questionsStore, chap);
    saveUserQuestionsStore(nextStore, { skipQuestionBankCacheMirror: true });
    props.onStoreUpdated?.(nextStore);
    try {
      const { saveChapterToSupabase } = await import("../utils/supabaseSyncService");
      const res = await saveChapterToSupabase(chap);
      if (!res.cloudSynced) {
        triggerAdminToast("info", "Saved Locally", res.message);
      }
    } catch {}
  };

  const handleEditTopic = async (top: Topic) => {
    const nextStore = editTopic(props.questionsStore, top);
    saveUserQuestionsStore(nextStore, { skipQuestionBankCacheMirror: true });
    props.onStoreUpdated?.(nextStore);
    try {
      const { saveTopicToSupabase } = await import("../utils/supabaseSyncService");
      const res = await saveTopicToSupabase(top);
      if (!res.cloudSynced) {
        triggerAdminToast("info", "Saved Locally", res.message);
      }
    } catch {}
  };

  const handleEditSubTopic = async (subTop: SubTopic) => {
    if (props.onEditSubTopic) {
      await props.onEditSubTopic(subTop);
      return;
    }
    const nextStore = editSubTopic(props.questionsStore, subTop);
    saveUserQuestionsStore(nextStore, { skipQuestionBankCacheMirror: true });
    props.onStoreUpdated?.(nextStore);
    try {
      const { saveSubTopicToSupabase } = await import("../utils/supabaseSyncService");
      const res = await saveSubTopicToSupabase(subTop);
      if (!res.cloudSynced) {
        triggerAdminToast("info", "Saved Locally", res.message);
      }
    } catch {}
  };

  // Structured 8 Pillars for Minimalist Unified Navigation Menu
  const executivePillars: AdminMenuPillarItem[] = React.useMemo(
    () => [
      {
        id: "dashboard",
        shortTitle: "Overview",
        title: "Dashboard",
        subtitle: "Live KPIs, analytics, traffic & accuracy heatmap",
        icon: LayoutDashboard,
        category: "Workspace",
        subItems: [
          { id: "dashboard:overview", label: "Overview", keywords: "home kpi summary stats", subTab: "overview" },
          { id: "dashboard:analytics", label: "Analytics", keywords: "metrics charts heatmap", subTab: "analytics" },
        ],
      },
      {
        id: "academic",
        shortTitle: "Content",
        title: "Content Hub",
        subtitle: "Syllabus, question bank, import, health & doubts",
        icon: BookOpen,
        badge: `${totalQuestionsCount}`,
        category: "Workspace",
        subItems: [
          { id: "academic:syllabus", label: "Syllabus", keywords: "subjects chapters topics", subTab: "syllabus" },
          { id: "academic:questions", label: "Questions", keywords: "mcq browse edit", subTab: "questions", badge: `${totalQuestionsCount}` },
          ...(rbacPermissions.canCreateQ
            ? [{ id: "academic:import", label: "Import", keywords: "excel csv ai html paste manual", subTab: "import" }]
            : []),
          { id: "academic:qa", label: "Health", keywords: "qa duplicates audit recycle", subTab: "qa" },
          ...(rbacPermissions.canViewSupport
            ? [{ id: "academic:doubts", label: "Doubts", keywords: "reports flags objections", subTab: "doubts" }]
            : []),
        ],
      },
      {
        id: "tests",
        shortTitle: "Tests",
        title: "Tests",
        subtitle: "Live tests, PYQ papers & premium test series",
        icon: Trophy,
        badge: testsStats.liveActiveCount > 0 ? `${testsStats.liveActiveCount} Live` : undefined,
        category: "Operations",
        subItems: [
          { id: "tests:main", label: "Live Tests & PYQ", keywords: "live tests pyq vault premium test series", subTab: "main" },
        ],
      },
      {
        id: "students",
        shortTitle: "Students",
        title: "Students",
        subtitle: "Student directory & 360° profiles",
        icon: Users,
        category: "Operations",
        subItems: [
          { id: "students:main", label: "Directory", keywords: "students crm profiles users registered", subTab: "main" },
        ],
      },
      {
        id: "comms",
        shortTitle: "Comms",
        title: "Comms",
        subtitle: "Banners, notifications & inbox",
        icon: Megaphone,
        category: "Operations",
        subItems: [
          ...(rbacPermissions.canViewContent
            ? [
                // Exam Guides/Articles removed — managed in dishapyq-website repo
                { id: "comms:banners", label: "Banners", keywords: "carousel promo", subTab: "banners" },
              ]
            : []),
          ...(rbacPermissions.canSendBroadcasts
            ? [{ id: "comms:notifications", label: "Notifications", keywords: "broadcast push alerts", subTab: "notifications" }]
            : []),
          ...(rbacPermissions.canViewSupport
            ? [{ id: "comms:inbox", label: "Inbox", keywords: "messages contact", subTab: "inbox" }]
            : []),
        ],
      },
      {
        id: "revenue",
        shortTitle: "Revenue",
        title: "Revenue & VIP",
        subtitle: "Orders, plans, coupons, refunds & gateway",
        icon: CreditCard,
        category: "Operations",
        subItems: [
          { id: "revenue:overview", label: "Overview", keywords: "revenue analytics", subTab: "overview" },
          { id: "revenue:orders", label: "Orders", keywords: "payments cashfree upi", subTab: "orders" },
          { id: "revenue:subscriptions", label: "VIP Subs", keywords: "subscriptions active", subTab: "subscriptions" },
          { id: "revenue:cashfree-intel", label: "Cashfree", keywords: "gateway logs", subTab: "cashfree-intel" },
          { id: "revenue:coupons", label: "Coupons", keywords: "promo discount", subTab: "coupons" },
          { id: "revenue:refunds", label: "Refunds", keywords: "refund", subTab: "refunds" },
          { id: "revenue:gateway", label: "Gateway", keywords: "cashfree keys", subTab: "gateway" },
          { id: "revenue:plans", label: "Plans", keywords: "vip pricing free matrix limits", subTab: "plans" },
        ],
      },
      {
        id: "app_control",
        shortTitle: "App Control",
        title: "App Control",
        subtitle: "Maintenance status, modules & version updates",
        icon: Sliders,
        category: "System",
        subItems: [
          { id: "app_control:status", label: "Status", keywords: "maintenance read-only notice", subTab: "status" },
          { id: "app_control:modules", label: "Modules", keywords: "features toggle vip hidden", subTab: "modules" },
          { id: "app_control:updates", label: "Updates", keywords: "version force update rollback", subTab: "updates" },
        ],
      },
      {
        id: "system",
        shortTitle: "System",
        title: "System",
        subtitle: "AI engine, AdMob, staff RBAC & backups",
        icon: Settings,
        category: "System",
        subItems: [
          ...(rbacPermissions.canViewAI
            ? [{ id: "system:ai", label: "AI Engine", keywords: "disha ai tokens gemini keys", subTab: "ai" }]
            : []),
          ...(rbacPermissions.canEditAppSettings
            ? [{ id: "system:admob", label: "AdMob", keywords: "google ads monetization units", subTab: "admob" }]
            : []),
          ...(rbacPermissions.canViewStaffSection
            ? [{ id: "system:staff", label: "Staff", keywords: "roles permissions team", subTab: "staff" }]
            : []),
          ...(rbacPermissions.canViewBackups
            ? [{ id: "system:backup", label: "Backup", keywords: "restore json supabase export", subTab: "backup" }]
            : []),
        ],
      },
    ],
    [totalQuestionsCount, testsStats.liveActiveCount, rbacPermissions]
  );

  const activeSubItemId = React.useMemo(() => {
    switch (activePillar) {
      case "dashboard":
        return `dashboard:${subTabDashboard}`;
      case "academic":
        return `academic:${subTabAcademic}`;
      case "tests":
        return "tests:main";
      case "students":
        return "students:main";
      case "comms":
        return `comms:${subTabComms}`;
      case "revenue":
        return `revenue:${subTabRevenue}`;
      case "app_control":
        return `app_control:${subTabAppControl}`;
      case "system":
        return `system:${subTabSystem}`;
      default:
        return "dashboard:overview";
    }
  }, [
    activePillar,
    subTabDashboard,
    subTabAcademic,
    subTabComms,
    subTabRevenue,
    subTabAppControl,
    subTabSystem,
  ]);

  const visiblePillars = React.useMemo(() => {
    const allowed: Record<AdminPillar, boolean> = {
      dashboard: true,
      academic: rbacPermissions.canViewAcademic,
      tests: rbacPermissions.canViewTests,
      students: rbacPermissions.canViewUsers,
      comms: rbacPermissions.canViewComms,
      revenue: rbacPermissions.canViewRevenue,
      app_control: rbacPermissions.canViewAppSettings,
      system: rbacPermissions.canViewSystem,
    };
    return executivePillars.filter((p) => allowed[p.id]);
  }, [executivePillars, rbacPermissions]);

  const isActivePillarAllowed = React.useMemo(
    () => visiblePillars.some((p) => p.id === activePillar),
    [visiblePillars, activePillar]
  );

  React.useEffect(() => {
    if (activePillar === "academic") {
      if (subTabAcademic === "import" && !rbacPermissions.canCreateQ) {
        setSubTabAcademic("syllabus");
      } else if (subTabAcademic === "doubts" && !rbacPermissions.canViewSupport) {
        setSubTabAcademic("syllabus");
      }
    }
  }, [activePillar, subTabAcademic, rbacPermissions.canCreateQ, rbacPermissions.canViewSupport]);

  React.useEffect(() => {
    if (activePillar !== "comms") return;
    const commsAllowed: Record<CommsTabId, boolean> = {
      banners: rbacPermissions.canViewContent,
      notifications: rbacPermissions.canSendBroadcasts,
      inbox: rbacPermissions.canViewSupport,
    };
    if (!commsAllowed[subTabComms]) {
      const firstAllowed = (Object.keys(commsAllowed) as CommsTabId[]).find((key) => commsAllowed[key]);
      if (firstAllowed) setSubTabComms(firstAllowed);
    }
  }, [activePillar, subTabComms, rbacPermissions]);

  React.useEffect(() => {
    if (activePillar === "system" && subTabSystem === "ai" && subTabAI === "keys" && !rbacPermissions.canManageAIKeys) {
      setSubTabAI("tokens");
    }
  }, [activePillar, subTabSystem, subTabAI, rbacPermissions.canManageAIKeys]);

  React.useEffect(() => {
    if (activePillar !== "system") return;
    const systemAllowed: Record<SystemTabId, boolean> = {
      ai: rbacPermissions.canViewAI,
      admob: rbacPermissions.canEditAppSettings,
      staff: rbacPermissions.canViewStaffSection,
      backup: rbacPermissions.canViewBackups,
    };
    if (!systemAllowed[subTabSystem]) {
      const firstAllowed = (Object.keys(systemAllowed) as SystemTabId[]).find((key) => systemAllowed[key]);
      if (firstAllowed) setSubTabSystem(firstAllowed);
    }
  }, [activePillar, subTabSystem, rbacPermissions]);

  const currentPillarMeta = visiblePillars.find((p) => p.id === activePillar) || visiblePillars[0] || executivePillars[0];
  const currentSubItemLabel = React.useMemo(() => {
    const match = currentPillarMeta.subItems.find((s) => s.id === activeSubItemId);
    return match?.label || currentPillarMeta.shortTitle;
  }, [currentPillarMeta, activeSubItemId]);

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-ink-900 text-slate-900 dark:text-slate-50 font-sans selection:bg-disha-purple selection:text-white transition-colors duration-200">
      <AdminNavigationMenu
        pillars={visiblePillars}
        activePillar={activePillar}
        activeSubItemId={activeSubItemId}
        isMobileOpen={isSidebarOpen}
        onCloseMobile={() => setIsSidebarOpen(false)}
        isDesktopCollapsed={isSidebarCollapsed}
        onToggleDesktopCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        onSelectDestination={handleSelectDestination}
        userProfile={props.userProfile}
        staffRole={staffRole}
        isSuperAdmin={isSuperAdmin}
        isDark={isDark}
        themeMode={effectiveThemeMode}
        onToggleTheme={toggleTheme}
        onSetThemeMode={props.onSetThemeMode}
        canSyncCloud={rbacPermissions.canSyncCloud}
        pendingSyncCount={pendingSyncCount}
        isSyncing={Boolean(syncProgress && syncProgress.status === "syncing")}
        onSyncClick={handleSyncInit}
        onExitAdmin={props.onExitAdmin}
        onSignOut={handleAdminSignOut}
       />

      {/* ===================================================================== */}
      {/* 3. MAIN WORKSPACE COLUMN                                              */}
      {/* ===================================================================== */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* UNIFIED TOP BAR (Safe-area aware for Android + clean on Web) */}
        <header
          className={`sticky top-0 z-30 bg-white/95 dark:bg-ink-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-ink-600 pt-[env(safe-area-inset-top,0px)] transition-shadow duration-200 ${
            isHeaderScrolled ? "admin-shadow-card" : ""
          }`}
        >
          <div className="px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3 max-w-6xl mx-auto w-full">
            {/* Left: Menu trigger + context */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setIsSidebarOpen(true)}
                aria-label="Open admin menu"
                aria-expanded={isSidebarOpen}
                aria-controls="admin-mobile-menu"
                className="lg:hidden group relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-slate-200/90 dark:border-[#3A2F66] bg-white/90 dark:bg-ink-800/90 text-slate-700 dark:text-slate-100 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_16px_rgba(15,23,42,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.25),0_8px_18px_rgba(0,0,0,0.18)] transition-ui duration-150 cursor-pointer hover:-translate-y-[1px] hover:border-slate-300 dark:hover:border-[#5B4A93] hover:bg-white dark:hover:bg-[#211A40] active:translate-y-0 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-ink-900"
              >
                <span className="absolute inset-0 rounded-[14px] bg-gradient-to-b from-white/70 to-transparent dark:from-white/[0.06] pointer-events-none" aria-hidden="true"  />
                <span className="relative flex flex-col items-start justify-center gap-[3px]" aria-hidden="true">
                  <span className={`h-[1.75px] rounded-full bg-current transition-ui duration-150 ${isSidebarOpen ? "w-4" : "w-4"}`}  />
                  <span className={`h-[1.75px] rounded-full bg-current/80 transition-ui duration-150 ${isSidebarOpen ? "w-3" : "w-3"}`}  />
                  <span className={`h-[1.75px] rounded-full bg-current/60 transition-ui duration-150 ${isSidebarOpen ? "w-4" : "w-2.5"}`}  />
                </span>
              </button>

              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <h1 className="font-bold text-[15px] sm:text-base tracking-tight text-slate-900 dark:text-white truncate">
                    {currentPillarMeta.title}
                  </h1>
                  <span className="text-slate-300 dark:text-slate-600 text-xs shrink-0" aria-hidden="true">/</span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                    {currentSubItemLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate hidden md:block">
                  {currentPillarMeta.subtitle}
                </p>
              </div>
            </div>

            {/* Right: actions */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {showR2Toast && (
                <div
                  role="status"
                  aria-live="polite"
                  className="fixed left-1/2 -translate-x-1/2 z-[9999] pointer-events-none px-4 py-2.5 rounded-full bg-emerald-600 text-white shadow-[0_12px_28px_-8px_rgba(5,150,105,0.6)] flex items-center gap-2 text-xs sm:text-sm font-bold whitespace-nowrap"
                  style={{ top: "max(14px, calc(env(safe-area-inset-top, 0px) + 10px))" }}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>R2 Publish Success!</span>
                </div>
              )}

              {rbacPermissions.canSyncCloud && (
                <button
                  type="button"
                  onClick={handlePublishToR2}
                  disabled={r2PublishState.status === "publishing"}
                  className={`flex items-center gap-1.5 min-h-[44px] h-11 px-2.5 sm:px-3 rounded-xl text-sm font-medium transition-colors active:scale-95 cursor-pointer disabled:opacity-60 ${
                    r2PublishState.status === "success"
                      ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300"
                      : r2PublishState.status === "error"
                      ? "bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300"
                      : "text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                  }`}
                  title={
                    r2PublishState.message ||
                    "Publish verified Supabase questions to Cloudflare R2 CDN (students see updates in 2–5 min)"
                  }
                  aria-label="Publish to R2 CDN"
                >
                  <CloudUpload
                    className={`w-4 h-4 shrink-0 ${
                      r2PublishState.status === "publishing" ? "animate-pulse" : ""
                    }`}
                  />
                  <span className="hidden sm:inline">
                    {r2PublishState.status === "publishing"
                      ? "Publishing..."
                      : r2PublishState.status === "success"
                      ? "R2 Queued"
                      : r2PublishState.status === "error"
                      ? "R2 Error"
                      : "Publish R2"}
                  </span>
                </button>
              )}

              {rbacPermissions.canSyncCloud && (
                <button
                  type="button"
                  onClick={handleSyncInit}
                  className={`relative flex items-center gap-1.5 min-h-[44px] h-11 px-2.5 sm:px-3 rounded-xl text-sm font-medium transition-colors active:scale-95 cursor-pointer ${
                    pendingSyncCount > 0
                      ? "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/50"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-800"
                  }`}
                  title={pendingSyncCount > 0 ? `Push ${pendingSyncCount} pending local item(s) to Supabase` : "Sync to Supabase Cloud"}
                  aria-label="Cloud Sync"
                >
                  <RefreshCw className={`w-4 h-4 shrink-0 ${syncProgress && syncProgress.status === "syncing" ? "animate-spin" : ""}`}  />
                  <span className="hidden sm:inline">{pendingSyncCount > 0 ? "Sync" : "Synced"}</span>
                  {pendingSyncCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-semibold leading-[18px] text-center bg-amber-500 text-white tabular-nums">
                      {pendingSyncCount > 99 ? "99+" : pendingSyncCount}
                    </span>
                  )}
                </button>
              )}

              <AdminThemeToggle mode={effectiveThemeMode} onCycle={toggleTheme} variant="icon" />

              <div className="relative" ref={adminMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsAdminMenuOpen(!isAdminMenuOpen)}
                  className="flex items-center gap-1 min-h-[44px] h-11 pl-1.5 pr-2 rounded-xl hover:bg-slate-100 dark:hover:bg-ink-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  aria-label="Admin Account Menu"
                  aria-expanded={isAdminMenuOpen}
                >
                  <div className="w-7 h-7 rounded-full bg-disha-purple text-white flex items-center justify-center font-semibold text-xs">
                    {(props.userProfile?.name?.charAt(0) || "A").toUpperCase()}
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block"  />
                </button>

                <AnimatePresence>
                  {isAdminMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: -4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -4 }}
                      transition={{ duration: motionTokens.duration.fast, ease: motionTokens.easing.smooth }}
                      style={{ transformOrigin: "top right" }}
                      className="absolute right-0 mt-2 w-56 admin-elevated rounded-[20px] p-1.5 z-50"
                    >
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-ink-600 mb-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {props.userProfile?.name || "Administrator"}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {props.userProfile?.email || "admin@dishapyq.com"}
                      </p>
                    </div>

                    {props.onExitAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsAdminMenuOpen(false);
                          props.onExitAdmin?.();
                        }}
                        className="w-full min-h-[44px] text-left px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-700 rounded-xl flex items-center gap-2 cursor-pointer"
                      >
                        <Home className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light"  />
                        <span>Student App</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleAdminSignOut}
                      className="w-full min-h-[44px] text-left px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-xl flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5"  />
                      <span>Sign Out</span>
                    </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </header>

        <AdminQuotaAlert  />

        {/* MAIN SCROLLABLE CONTENT */}
        <div
          className="flex-1 overflow-y-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-[calc(6.75rem+env(safe-area-inset-bottom,0px))] lg:pb-10"
          onScroll={(e) => setIsHeaderScrolled(e.currentTarget.scrollTop > 8)}
        >
          <div className="max-w-6xl mx-auto">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={[
                  activePillar,
                  activeSubItemId,
                  subTabDashboard,
                  subTabAcademic,
                  subTabComms,
                  subTabRevenue,
                  subTabAppControl,
                  subTabSystem,
                  subTabAI,
                ].join(":")}
                {...safeEnterExit(8)}
                transition={{ duration: motionTokens.duration.normal, ease: motionTokens.easing.smooth }}
                className="space-y-5"
              >

            {/* ============================================================== */}
            {/* RBAC ACCESS GUARD FOR DIRECT URL / RESTRICTED PILLARS          */}
            {/* ============================================================== */}
            {!isActivePillarAllowed && (
              <div className="bg-white dark:bg-ink-800 rounded-[20px] p-6 sm:p-8 border border-rose-200 dark:border-rose-900/50 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                  <ShieldAlert className="w-6 h-6"  />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    Access Restricted
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Your current role ({staffRole}) does not have permission to open this section.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectPillar("dashboard", "overview")}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <LayoutDashboard className="w-3.5 h-3.5"  />
                  <span>Return to Overview</span>
                </button>
              </div>
            )}

            {/* ============================================================== */}
            {/* PILLAR 1: DASHBOARD                                            */}
            {/* ============================================================== */}
            {activePillar === "dashboard" && isActivePillarAllowed && (
              <div className="space-y-4">
                <AdminSegmentedControl
                  ariaLabel="Dashboard tabs"
                  options={[
                    { id: "overview", label: "Overview" },
                    { id: "analytics", label: "Analytics" },
                  ]}
                  value={subTabDashboard}
                  onChange={(id) => setSubTabDashboard(id as typeof subTabDashboard)}
                 />

                <React.Suspense fallback={<AdminSectionLoader type="page" title="Loading Dashboard..."  />}>
                  {subTabDashboard === "overview" && (
                    <AdminDashboardSection
                      questionsStore={props.questionsStore}
                      onSelectUser={(user: UserProfile) => {
                        if (!rbacPermissions.canViewUsers) {
                          triggerAdminToast("info", "Access Restricted", "Your role cannot open student profiles.");
                          return;
                        }
                        if (user?.id) {
                          setSelectedCrmStudentId(user.id);
                        }
                        handleSelectPillar("students");
                      }}
                      onNavigateSection={(section: string) => {
                        const map: Record<string, [AdminPillar, string?]> = {
                          dashboard: ["dashboard", "overview"],
                          analytics: ["dashboard", "analytics"],
                          activity: ["dashboard", "analytics"],
                          curriculum: ["academic", "syllabus"],
                          questions: ["academic", "questions"],
                          health: ["academic", "qa"],
                          reports: ["academic", "doubts"],
                          doubts: ["academic", "doubts"],
                          users: ["students"],
                          students: ["students"],
                          banners: ["comms", "banners"],
                          news: ["comms", "banners"],
                          articles: ["comms", "banners"],
                          messages: ["comms", "inbox"],
                          tests: ["tests"],
                          "ai-api": ["system", "ai"],
                        };
                        const target = map[section] || ["dashboard", "overview"];
                        if (!visiblePillars.some((p) => p.id === target[0])) {
                          triggerAdminToast("info", "Access Restricted", "Your role does not have access to that section.");
                          return;
                        }
                        if (section === "ai-api" && rbacPermissions.canManageAIKeys) {
                          setSubTabAI("keys");
                        }
                        handleSelectPillar(target[0], target[1]);
                      }}
                     />
                  )}
                  {subTabDashboard === "analytics" && (
                    <AdminAnalyticsDashboard
                      subjects={combinedSubjectsList}
                      onSelectUser={(userId: string) => {
                        if (!rbacPermissions.canViewUsers) {
                          triggerAdminToast("info", "Access Restricted", "Your role cannot open student profiles.");
                          return;
                        }
                        if (userId) {
                          setSelectedCrmStudentId(userId);
                        }
                        handleSelectPillar("students");
                      }}
                      onNavigateSection={(section: string) => {
                        const map: Record<string, [AdminPillar, string?]> = {
                          reports: ["academic", "doubts"],
                          doubts: ["academic", "doubts"],
                          questions: ["academic", "questions"],
                          students: ["students"],
                          users: ["students"],
                          tests: ["tests"],
                          curriculum: ["academic", "syllabus"],
                          dashboard: ["dashboard", "overview"],
                          analytics: ["dashboard", "analytics"],
                        };
                        const target = map[section] || ["dashboard", "analytics"];
                        if (!visiblePillars.some((p) => p.id === target[0])) {
                          triggerAdminToast("info", "Access Restricted", "Your role does not have access to that section.");
                          return;
                        }
                        handleSelectPillar(target[0], target[1]);
                      }}
                     />
                  )}
                </React.Suspense>
              </div>
            )}

            {/* ============================================================== */}
            {/* PILLAR 2: CONTENT HUB                                          */}
            {/* ============================================================== */}
            {activePillar === "academic" && isActivePillarAllowed && (
              <div className="space-y-4">
                <AdminSegmentedControl
                  ariaLabel="Content tabs"
                  options={[
                    { id: "syllabus", label: "Syllabus", icon: Layers },
                    { id: "questions", label: "Questions", icon: Database },
                    ...(rbacPermissions.canCreateQ ? [{ id: "import", label: "Import", icon: Upload }] : []),
                    { id: "qa", label: "Health", icon: Stethoscope },
                    ...(rbacPermissions.canViewSupport ? [{ id: "doubts", label: "Doubts", icon: HelpCircle }] : []),
                  ]}
                  value={subTabAcademic}
                  onChange={(id) =>
                    React.startTransition(() => setSubTabAcademic(id as typeof subTabAcademic))
                  }
                 />

                {subTabAcademic === "syllabus" && (
                  <React.Suspense fallback={<AdminSectionLoader type="tree" title="Loading Syllabus..."  />}>
                    <AdminSyllabusSection
                      subjects={combinedSubjectsList}
                      chapters={combinedChaptersList}
                      questionsStore={props.questionsStore}
                      onStoreUpdated={props.onStoreUpdated}
                      onShowAddSubject={props.onShowAddSubject}
                      onShowAddChapter={props.onShowAddChapter}
                      onShowAddTopic={props.onShowAddTopic}
                      onShowAddSubTopic={props.onShowAddSubTopic}
                      onShowAddQuestions={props.onShowAddQuestions}
                      onShowManageSyllabus={props.onShowManageSyllabus}
                      onShowManageExamCategories={props.onShowManageExamCategories}
                      promptDeleteSubject={(subjectId, subjectTitle) => {
                        setDeleteConfirmTarget({ type: "subject", id: subjectId, title: subjectTitle });
                      }}
                      promptDeleteChapter={(chapterId, chapterTitle) => {
                        setDeleteConfirmTarget({ type: "chapter", id: chapterId, title: chapterTitle });
                      }}
                      promptDeleteTopic={(topicId, topicTitle, chapterId) => {
                        setDeleteConfirmTarget({ type: "topic", id: topicId, title: topicTitle, chapterId });
                      }}
                      promptDeleteSubTopic={(subTopicId, subTopicTitle, topicId) => {
                        setDeleteConfirmTarget({ type: "subtopic", id: subTopicId, title: subTopicTitle, topicId });
                      }}
                      onEditSubject={handleEditSubject}
                      onEditChapter={handleEditChapter}
                      onEditTopic={handleEditTopic}
                      onEditSubTopic={handleEditSubTopic}
                      isDeletingCloud={isDeletingCloud}
                      syllabusViewTab={syllabusViewTab}
                      setSyllabusViewTab={setSyllabusViewTab}
                     />
                  </React.Suspense>
                )}

                {subTabAcademic === "questions" && (
                  <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading Question Bank..." />}>
                    <InlineQuestionBankExplorer
                      subjects={combinedSubjectsList}
                      chapters={combinedChaptersList}
                      totalQuestionsCount={totalQuestionsCount}
                      onEditQuestion={props.onEditQuestion}
                      onDeleteQuestion={props.onDeleteQuestion}
                      onBulkDeleteQuestions={props.onBulkDeleteQuestions}
                      onBulkMoveQuestions={props.onBulkMoveQuestions}
                    />
                  </React.Suspense>
                )}

                {subTabAcademic === "import" && rbacPermissions.canCreateQ && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="bg-white dark:bg-ink-800 rounded-[20px] p-4 border border-slate-200 dark:border-ink-600 flex flex-col justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                          <PenLine className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Manual / JSON</h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            Add single MCQs, paste JSON, or upload structured files.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => props.onShowAddQuestions(undefined, undefined, undefined, "paste")}
                        className="w-full h-9 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs transition-ui active:scale-95 cursor-pointer"
                      >
                        Add Questions
                      </button>
                    </div>

                    <div className="bg-white dark:bg-ink-800 rounded-[20px] p-4 border border-slate-200 dark:border-ink-600 flex flex-col justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <FileSpreadsheet className="w-5 h-5"  />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Excel / CSV</h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            Upload .xlsx, .csv or .tsv with auto column mapping.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowExcelCsvImporter(true)}
                        className="w-full h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-ui active:scale-95 cursor-pointer"
                      >
                        Import Sheet
                      </button>
                    </div>

                    <div className="bg-white dark:bg-ink-800 rounded-[20px] p-4 border border-slate-200 dark:border-ink-600 flex flex-col justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                          <Sparkles className="w-5 h-5"  />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">AI Parser</h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            Paste raw Hindi/English text to structure MCQs with AI.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={props.onShowAIImport}
                        className="w-full h-9 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white font-bold text-xs transition-ui active:scale-95 cursor-pointer"
                      >
                        Launch AI Parser
                      </button>
                    </div>

                    <div className="bg-white dark:bg-ink-800 rounded-[20px] p-4 border border-slate-200 dark:border-ink-600 flex flex-col justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <FileCode className="w-5 h-5"  />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">HTML Parser</h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            Extract clean MCQs directly from HTML test files.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={props.onShowHTMLImport}
                        className="w-full h-9 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition-ui active:scale-95 cursor-pointer"
                      >
                        Open HTML Parser
                      </button>
                    </div>
                  </div>
                )}

                {subTabAcademic === "qa" && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white dark:bg-ink-800 p-3 rounded-[20px] border border-slate-200 dark:border-ink-600">
                      <div className="flex items-center gap-2 px-1">
                        <Activity className="w-4 h-4 text-disha-purple"  />
                        <span className="text-xs font-bold text-slate-900 dark:text-white">Quick Tools</span>
                      </div>

                      <div className="grid grid-cols-3 sm:flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowDuplicateHubModal(true)}
                          className="h-8 px-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-amber-700 dark:text-amber-300 text-[11px] font-bold rounded-xl transition-ui cursor-pointer flex items-center justify-center gap-1 truncate"
                        >
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0"  />
                          <span className="truncate">Duplicates</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowRecycleBinModal(true)}
                          className="h-8 px-2.5 bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/50 text-sky-700 dark:text-sky-300 text-[11px] font-bold rounded-xl transition-ui cursor-pointer flex items-center justify-center gap-1 truncate"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5 shrink-0"  />
                          <span className="truncate">Bin ({props.questionsStore?.recycleBinQuestions?.length || 0})</span>
                        </button>

                        {rbacPermissions.canDeleteQ && (
                          <button
                            type="button"
                            onClick={() => setShowBulkDeleteModal(true)}
                            className="h-8 px-2.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-[11px] font-bold rounded-xl transition-ui cursor-pointer flex items-center justify-center gap-1 truncate"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0"  />
                            <span className="truncate">Bulk Del</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <React.Suspense fallback={<AdminSectionLoader type="cards" title="Auditing Content Health..."  />}>
                      <QuestionHealthAuditor
                        chapters={combinedChaptersList}
                        subjects={combinedSubjectsList}
                        questionsStore={props.questionsStore}
                        onStoreUpdated={props.onStoreUpdated}
                       />
                    </React.Suspense>
                  </div>
                )}

                {subTabAcademic === "doubts" && rbacPermissions.canViewSupport && (
                  <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading Doubts Desk..." />}>
                    <QuestionReportDesk
                      questions={getCombinedQuestions(combinedChaptersList, props.questionsStore)}
                      subjects={combinedSubjectsList}
                      chapters={combinedChaptersList}
                      onUpdateQuestion={(updatedQ) => {
                        if (props.questionsStore) {
                          const updatedStore = editQuestionInStore(props.questionsStore, updatedQ);
                          saveUserQuestionsStore(updatedStore);
                          props.onStoreUpdated?.(updatedStore);
                          import("../utils/supabaseSyncService").then(({ upsertQuestionsToSupabase }) => {
                            upsertQuestionsToSupabase([updatedQ]).catch(console.warn);
                          });
                        }
                      }}
                     />
                  </React.Suspense>
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* PILLAR 3: TESTS                                                */}
            {/* ============================================================== */}
            {activePillar === "tests" && isActivePillarAllowed && (
              <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading Tests..."  />}>
                <AdminTestManagementSection
                  chapters={combinedChaptersList}
                  subjects={combinedSubjectsList}
                  userProfile={props.userProfile}
                 />
              </React.Suspense>
            )}

            {/* ============================================================== */}
            {/* PILLAR 4: STUDENTS                                             */}
            {/* ============================================================== */}
            {activePillar === "students" && isActivePillarAllowed && (
              <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading Students..." />}>
                <StudentCrmHub
                  userProfile={props.userProfile}
                  adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"}
                  initialStudentId={selectedCrmStudentId}
                  onStudentCleared={() => setSelectedCrmStudentId(null)}
                />
              </React.Suspense>
            )}

            {/* ============================================================== */}
            {/* PILLAR 5: COMMS (ARTICLES · BANNERS · NOTIFICATIONS · INBOX)   */}
            {/* ============================================================== */}
            {activePillar === "comms" && isActivePillarAllowed && (
              <div className="space-y-4">
                <AdminSegmentedControl
                  ariaLabel="Comms tabs"
                  options={[
                    ...(rbacPermissions.canViewContent ? [{ id: "banners", label: "Banners", icon: ImageIcon }] : []),
                    ...(rbacPermissions.canSendBroadcasts ? [{ id: "notifications", label: "Notifications", icon: Bell }] : []),
                    ...(rbacPermissions.canViewSupport ? [{ id: "inbox", label: "Inbox", icon: Mail }] : []),
                  ]}
                  value={subTabComms}
                  onChange={(id) => setSubTabComms(id as CommsTabId)}
                 />

                <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading Comms..." />}>
                  {subTabComms === "banners" && rbacPermissions.canViewContent && (
                    <AdminBannerManagementSection />
                  )}
                  {subTabComms === "notifications" && rbacPermissions.canSendBroadcasts && (
                    <AdminNotificationsPage
                      adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"}
                      activeTab={subTabNotifications}
                      onTabChange={setSubTabNotifications}
                    />
                  )}
                  {subTabComms === "inbox" && rbacPermissions.canViewSupport && (
                    <AdminMessagesSection onBackToAdmin={() => handleSelectPillar("dashboard")} />
                  )}
                </React.Suspense>
              </div>
            )}

            {/* ============================================================== */}
            {/* PILLAR 6: REVENUE & VIP (FLAT 1-LEVEL TABS)                    */}
            {/* ============================================================== */}
            {activePillar === "revenue" && isActivePillarAllowed && (
              <div className="space-y-4">
                <AdminSegmentedControl
                  ariaLabel="Revenue tabs"
                  options={[
                    { id: "overview", label: "Overview", icon: TrendingUp },
                    { id: "orders", label: "Orders", icon: CreditCard },
                    { id: "subscriptions", label: "VIP Subs", icon: CheckCircle2 },
                    { id: "cashfree-intel", label: "Cashfree", icon: Zap },
                    { id: "coupons", label: "Coupons", icon: Tag },
                    { id: "refunds", label: "Refunds", icon: ArrowDownLeft },
                    { id: "gateway", label: "Gateway", icon: Settings },
                    { id: "plans", label: "Plans", icon: Crown },
                  ]}
                  value={subTabRevenue}
                  onChange={(id) => setSubTabRevenue(id as RevenueTabId)}
                 />

                {subTabRevenue === "plans" ? (
                  <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading Plans..." />}>
                    <PlanManagementDashboard
                      adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"}
                     />
                  </React.Suspense>
                ) : (
                  <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading Revenue..." />}>
                    <MonetizationHub
                      adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"}
                      activeTab={subTabRevenue}
                      onTabChange={(tab) => setSubTabRevenue(tab)}
                      hideTabBar
                     />
                  </React.Suspense>
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* PILLAR 7: APP CONTROL (3 WORKING PAGES ONLY)                   */}
            {/* ============================================================== */}
            {activePillar === "app_control" && isActivePillarAllowed && (
              <div className="space-y-4">
                <AdminSegmentedControl
                  ariaLabel="App control tabs"
                  options={[
                    { id: "status", label: "Status", icon: ShieldAlert },
                    { id: "modules", label: "Modules", icon: Sliders },
                    { id: "updates", label: "Updates", icon: RotateCcw },
                  ]}
                  value={subTabAppControl}
                  onChange={(id) => setSubTabAppControl(id as AppControlTabId)}
                 />

                <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading App Control..." />}>
                  {subTabAppControl === "status" && (
                    <AppStatusControlPage adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"} />
                  )}
                  {subTabAppControl === "modules" && (
                    <ModulesControlPage adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"} />
                  )}
                  {subTabAppControl === "updates" && (
                    <UpdatesRollbackPage adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"} />
                  )}
                </React.Suspense>
              </div>
            )}

            {/* ============================================================== */}
            {/* PILLAR 8: SYSTEM (AI ENGINE · ADMOB · STAFF · BACKUP)          */}
            {/* ============================================================== */}
            {activePillar === "system" && isActivePillarAllowed && (
              <div className="space-y-4">
                <AdminSegmentedControl
                  ariaLabel="System tabs"
                  options={[
                    ...(rbacPermissions.canViewAI ? [{ id: "ai", label: "AI Engine", icon: Bot }] : []),
                    ...(rbacPermissions.canEditAppSettings ? [{ id: "admob", label: "AdMob", icon: Wrench }] : []),
                    ...(rbacPermissions.canViewStaffSection ? [{ id: "staff", label: "Staff", icon: ShieldCheck }] : []),
                    ...(rbacPermissions.canViewBackups ? [{ id: "backup", label: "Backup", icon: Archive }] : []),
                  ]}
                  value={subTabSystem}
                  onChange={(id) => setSubTabSystem(id as SystemTabId)}
                 />

                <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading System Tools..." />}>
                  {subTabSystem === "ai" && rbacPermissions.canViewAI && (
                    <div className="space-y-4">
                      {rbacPermissions.canManageAIKeys && (
                        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600">
                          <button
                            type="button"
                            onClick={() => setSubTabAI("tokens")}
                            className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                              subTabAI === "tokens"
                                ? "bg-disha-purple text-white"
                                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700"
                            }`}
                          >
                            <BarChart3 className="w-3.5 h-3.5" />
                            <span>Analytics</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSubTabAI("keys")}
                            className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                              subTabAI === "keys"
                                ? "bg-disha-purple text-white"
                                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700"
                            }`}
                          >
                            <Cpu className="w-3.5 h-3.5" />
                            <span>API Keys</span>
                          </button>
                        </div>
                      )}
                      {subTabAI === "keys" && rbacPermissions.canManageAIKeys ? (
                        <AIApiManagementSection />
                      ) : (
                        <DishaAIDashboard />
                      )}
                    </div>
                  )}

                  {subTabSystem === "admob" && rbacPermissions.canEditAppSettings && (
                    <AdminAdMobControlSection adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"} />
                  )}

                  {subTabSystem === "staff" && rbacPermissions.canViewStaffSection && (
                    <StaffManagementSection currentUserProfile={props.userProfile} />
                  )}

                  {subTabSystem === "backup" && rbacPermissions.canViewBackups && (
                    <BackupRestoreSection userProfile={props.userProfile} />
                  )}
                </React.Suspense>
              </div>
            )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 4. MODALS & DIALOGS                                                   */}
      {/* ===================================================================== */}
      {showExcelCsvImporter && (
        <React.Suspense fallback={null}>
          <ExcelCsvQuestionImporter
            subjects={combinedSubjectsList}
            chapters={combinedChaptersList}
            onClose={() => setShowExcelCsvImporter(false)}
            onImportQuestions={async (newQuestions: any[], newTopic?: any) => {
              if (props.onStoreUpdated && props.questionsStore) {
                const currentCustom = props.questionsStore.customQuestions || [];
                const currentCache = props.questionsStore.cloudCacheQuestions || [];
                const currentTopics = props.questionsStore.customTopics || [];
                const currentChapters = props.questionsStore.customChapters || [];

                const updatedTopics = [...currentTopics];
                if (newTopic && !updatedTopics.some(t => t.id === newTopic.id)) {
                  updatedTopics.push(newTopic);
                }

                const updatedChapters = [...currentChapters];
                if (newTopic) {
                  const chIdx = updatedChapters.findIndex(c => c.id === newTopic.chapterId);
                  if (chIdx !== -1) {
                    const exTopics = updatedChapters[chIdx].topics || [];
                    if (!exTopics.some(t => t.id === newTopic.id)) {
                      updatedChapters[chIdx] = {
                        ...updatedChapters[chIdx],
                        topics: [...exTopics, newTopic]
                      };
                    }
                  }
                }

                // Persist locally immediately as pending drafts
                const pendingQuestions = (newQuestions || []).map((q: any) => ({
                  ...q,
                  isUserAdded: true,
                  syncStatus: "pending" as const,
                }));
                const initialStore: UserQuestionsStore = {
                  ...props.questionsStore,
                  customQuestions: [...currentCustom, ...pendingQuestions],
                  customTopics: updatedTopics,
                  customChapters: updatedChapters
                };
                props.onStoreUpdated(initialStore);
                saveUserQuestionsStore(initialStore, { changedQuestions: pendingQuestions });

                // Sync newTopic & questions to Supabase in background without blocking UI
                import("../utils/supabaseSyncService").then(async ({ saveTopicToSupabase, upsertQuestionsToSupabase }) => {
                  if (newTopic) {
                    await saveTopicToSupabase(newTopic);
                  }
                  const syncRes = await upsertQuestionsToSupabase(pendingQuestions);
                  const syncedIds = new Set<string>(
                    syncRes.cloudSynced
                      ? pendingQuestions.map((q: any) => q.id)
                      : Array.isArray(syncRes.syncedIds)
                      ? syncRes.syncedIds
                      : []
                  );
                  if (syncedIds.size > 0) {
                    const cacheMap = new Map<string, any>();
                    currentCache.forEach((q: any) => q?.id && cacheMap.set(q.id, q));
                    pendingQuestions.forEach((q: any) => {
                      if (q?.id && syncedIds.has(q.id)) {
                        cacheMap.set(q.id, { ...q, syncStatus: "synced" });
                      }
                    });
                    const updatedStore: UserQuestionsStore = {
                      ...initialStore,
                      customQuestions: (initialStore.customQuestions || []).filter((q: any) => !syncedIds.has(q.id)),
                      cloudCacheQuestions: Array.from(cacheMap.values()),
                    };
                    props.onStoreUpdated?.(updatedStore);
                    saveUserQuestionsStore(updatedStore, { skipQuestionBankCacheMirror: true });
                    window.dispatchEvent(new CustomEvent("disha_cloud_sync_completed", { detail: { synced: syncedIds.size } }));
                  }
                  if (syncRes.success && syncRes.cloudSynced) {
                    triggerAdminToast(
                      "success",
                      "Excel Import Complete",
                      `${syncRes.count} questions imported and synced to Supabase!`
                    );
                  } else {
                    triggerAdminToast(
                      "info",
                      "Saved Locally (Auto-Syncing...)",
                      syncRes.message || syncRes.cloudErrorMessage || `${pendingQuestions.length} questions saved locally. Background sync will finish automatically.`
                    );
                  }
                }).catch((syncErr: any) => {
                  triggerAdminToast(
                    "info",
                    "Saved Locally (Cloud Sync Pending)",
                    syncErr?.message || `${pendingQuestions.length} questions saved locally. Run Cloud Sync to upload.`
                  );
                });
              }
            }}
           />
        </React.Suspense>
      )}

      {showBulkDeleteModal && (
        <React.Suspense fallback={null}>
          <BulkQuestionDeleteModal
            isOpen={showBulkDeleteModal}
            onClose={() => setShowBulkDeleteModal(false)}
            subjects={combinedSubjectsList}
            chapters={combinedChaptersList}
            questionsStore={props.questionsStore}
            onBulkDeleteQuestions={props.onBulkDeleteQuestions}
            onStoreUpdated={props.onStoreUpdated}
            onOpenRecycleBin={() => {
              setShowBulkDeleteModal(false);
              setShowRecycleBinModal(true);
            }}
           />
        </React.Suspense>
      )}

      {showRecycleBinModal && (
        <React.Suspense fallback={null}>
          <QuestionRecycleBinModal
            isOpen={showRecycleBinModal}
            onClose={() => setShowRecycleBinModal(false)}
            subjects={combinedSubjectsList}
            chapters={combinedChaptersList}
            questionsStore={props.questionsStore}
            onStoreUpdated={props.onStoreUpdated}
           />
        </React.Suspense>
      )}

      {showDuplicateHubModal && (
        <React.Suspense fallback={null}>
          <DuplicateQuestionsHubModal
            isOpen={showDuplicateHubModal}
            onClose={() => setShowDuplicateHubModal(false)}
            chapters={combinedChaptersList}
            questionsStore={props.questionsStore}
            onQuestionsUpdated={() => {
              if (props.onStoreUpdated) {
                props.onStoreUpdated(loadUserQuestionsStore());
              }
            }}
           />
        </React.Suspense>
      )}

      {syncProgress && (
        <React.Suspense fallback={null}>
          <SyncProgressModal progress={syncProgress} onClose={() => setSyncProgress(null)}  />
        </React.Suspense>
      )}

      {showConfirm && (
        <React.Suspense fallback={null}>
          <SyncConfirmationModal itemCount={getSyncCost()} onConfirm={handleSyncClick} onClose={() => setShowConfirm(false)}  />
        </React.Suspense>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteConfirmTarget)}
        title={
          deleteConfirmTarget?.type === "subject"
            ? "Delete Subject from Supabase"
            : deleteConfirmTarget?.type === "topic"
            ? "Delete Topic from Supabase"
            : deleteConfirmTarget?.type === "subtopic"
            ? "Delete Sub-Topic from Supabase"
            : "Delete Chapter from Supabase"
        }
        message={
          deleteConfirmTarget?.type === "subject"
            ? `Are you sure you want to delete subject "${deleteConfirmTarget?.title}"? This will delete the subject and its associated chapters/topics from Supabase Database.`
            : deleteConfirmTarget?.type === "topic"
            ? `Are you sure you want to delete topic "${deleteConfirmTarget?.title}"? This will delete the topic and its associated questions from Supabase Database.`
            : deleteConfirmTarget?.type === "subtopic"
            ? `Are you sure you want to delete sub-topic "${deleteConfirmTarget?.title}"? Its MCQs will NOT be deleted and will remain safely in the parent Topic.`
            : `Are you sure you want to delete chapter "${deleteConfirmTarget?.title}"? This will delete the chapter and its associated topics/questions from Supabase Database.`
        }
        confirmText="Confirm Delete"
        cancelText="Cancel"
        isDeleting={isDeletingCloud}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          if (!isDeletingCloud) setDeleteConfirmTarget(null);
        }}
       />

      {/* ===================================================================== */}
      {/* 5. MOBILE BOTTOM NAVIGATION BAR (< lg)                                */}
      {/* ===================================================================== */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] pt-2 pointer-events-none"
        aria-label="Admin Mobile Navigation"
      >
        <div className="pointer-events-auto mx-auto max-w-md rounded-[20px] border border-slate-200/90 dark:border-ink-600 bg-white/96 dark:bg-[#15102B]/96 backdrop-blur-md shadow-[0_8px_24px_rgba(15,23,42,0.08)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.28)]">
          <div className="grid grid-cols-5 gap-1 px-1.5 py-1.5">
            {visiblePillars.slice(0, 4).map((pillar) => {
              const Icon = pillar.icon;
              const isActive = activePillar === pillar.id && !isSidebarOpen;
              return (
                <button
                  key={pillar.id}
                  type="button"
                  onClick={() => handleSelectPillar(pillar.id)}
                  aria-label={pillar.title}
                  aria-current={isActive ? "page" : undefined}
                  className={`group relative flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl px-1 transition-colors duration-150 cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                    isActive
                      ? "text-disha-purple dark:text-[#C4B5FD]"
                      : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-ink-800 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="admin-mobile-nav-pill"
                      transition={springs.snappy}
                      className="absolute inset-0 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/16"
                      aria-hidden="true"
                     />
                  )}
                  <span
                    className={`absolute top-1.5 h-1 w-1 rounded-full transition-opacity z-10 ${
                      isActive ? "opacity-100 bg-disha-purple dark:bg-disha-purple-light" : "opacity-0"
                    }`}
                    aria-hidden="true"
                   />
                  <Icon className="w-[20px] h-[20px] relative z-10" strokeWidth={isActive ? 2 : 1.7}  />
                  <span className={`relative z-10 text-xs leading-none tracking-tight truncate max-w-full ${isActive ? "font-semibold" : "font-medium"}`}>
                    {pillar.shortTitle}
                  </span>
                </button>
              );
            })}

            {(() => {
              const isMenuActive =
                isSidebarOpen || !visiblePillars.slice(0, 4).some((p) => p.id === activePillar);
              return (
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen(true)}
                  aria-label="Open full admin menu"
                  aria-expanded={isSidebarOpen}
                  className={`relative flex min-h-[56px] flex-col items-center justify-center gap-1.5 rounded-xl px-1 transition-colors duration-150 cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                    isMenuActive
                      ? "text-disha-purple dark:text-[#C4B5FD]"
                      : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-ink-800 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {isMenuActive && (
                    <motion.span
                      layoutId="admin-mobile-nav-pill"
                      transition={springs.snappy}
                      className="absolute inset-0 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/16"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`absolute top-1.5 h-1 w-1 rounded-full transition-opacity z-10 ${
                      isMenuActive
                        ? "opacity-100 bg-disha-purple dark:bg-disha-purple-light"
                        : "opacity-0"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="relative z-10 flex h-5 w-5 flex-col items-start justify-center gap-[3px]" aria-hidden="true">
                    <span className="h-[1.75px] w-[16px] rounded-full bg-current" />
                    <span className="h-[1.75px] w-[11px] rounded-full bg-current/75" />
                    <span className="h-[1.75px] w-[14px] rounded-full bg-current/55" />
                  </span>
                  <span className={`relative z-10 text-xs leading-none tracking-tight ${isSidebarOpen ? "font-semibold" : "font-medium"}`}>Menu</span>
                </button>
              );
            })()}
          </div>
        </div>
      </nav>
    </div>
  );
};

export default AdminTab;
