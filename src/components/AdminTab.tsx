import * as React from "react";
import { 
  BookOpen, LayoutDashboard, Users, Terminal, X, 
  PlusCircle, Database, Settings, ShieldCheck, 
  Upload, Sparkles, Menu, Activity, Cpu, RefreshCw, Newspaper,
  Trophy, ChevronDown, Trash2, Building2,
  FileCode, Archive, LogOut, Timer, FileSpreadsheet, Home, Bot, Swords, ShieldAlert,
  ArchiveRestore, FileCheck, CalendarClock,
  Search, Stethoscope, BarChart3, Layers, Wrench,
  CreditCard, Wallet, Crown, Image as ImageIcon, HelpCircle, Bell, Mail
} from "lucide-react";
import { Subject, Chapter, Topic, SubTopic, UserQuestionsStore, UserProfile } from "../types";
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
import { motionTokens, safeEnterExit } from "../lib/motion-tokens";
import type { SyncProgressState } from "./admin/SyncProgressModal";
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
const AdminNewsSection = adminSafeLazy<any>(() => import("./admin/AdminNewsSectionV2"), "AdminNewsSection");
const AdminBannerManagementSection = adminSafeLazy<any>(() => import("./admin/AdminBannerManagementSection"), "AdminBannerManagementSection");
const AdminMessagesSection = adminSafeLazy<any>(() => import("./admin/AdminMessagesSection"), "AdminMessagesSection");
const AdminCurrentAffairsSection = adminSafeLazy<any>(() => import("./admin/AdminCurrentAffairsSection"), "AdminCurrentAffairsSection");
const AdminNotificationBroadcastSection = adminSafeLazy<any>(() => import("./admin/AdminNotificationBroadcastSection"), "AdminNotificationBroadcastSection");
const SmartNotificationHub = adminSafeLazy<any>(() => import("./admin/notifications/SmartNotificationHub"), "SmartNotificationHub");
const CrashReportsSection = adminSafeLazy<any>(() => import("./admin/CrashReportsSection"), "CrashReportsSection");
const DishaAIDashboard = adminSafeLazy<any>(() => import("./admin/DishaAIDashboard"), "DishaAIDashboard");
const AIApiManagementSection = adminSafeLazy<any>(() => import("./admin/AIApiManagementSection"), "AIApiManagementSection");
const ExportDataWidget = adminSafeLazy<any>(() => import("./admin/ExportDataWidget"), "ExportDataWidget");
const BackupRestoreSection = adminSafeLazy<any>(() => import("./admin/BackupRestoreSection"), "BackupRestoreSection");
const AdminFeatureControlSection = adminSafeLazy<any>(() => import("./admin/AdminFeatureControlSection"), "AdminFeatureControlSection");
const AdminAdMobControlSection = adminSafeLazy<any>(() => import("./admin/AdminAdMobControlSection"), "AdminAdMobControlSection");
const AdminPDFControlSection = adminSafeLazy<any>(() => import("./admin/AdminPDFControlSection"), "AdminPDFControlSection");
const SyncProgressModal = adminSafeLazy<any>(() => import("./admin/SyncProgressModal"), "SyncProgressModal");
const SyncConfirmationModal = adminSafeLazy<any>(() => import("./admin/SyncConfirmationModal"), "SyncConfirmationModal");
const ManageCoachingHierarchyModal = adminSafeLazy<any>(() => import("./admin/ManageCoachingHierarchyModal"), "ManageCoachingHierarchyModal");
const ExcelCsvQuestionImporter = adminSafeLazy<any>(() => import("./admin/ExcelCsvQuestionImporter"), "ExcelCsvQuestionImporter");
const BulkQuestionDeleteModal = adminSafeLazy<any>(() => import("./admin/BulkQuestionDeleteModal"), "BulkQuestionDeleteModal");
const QuestionReportDesk = adminSafeLazy<any>(() => import("./admin/QuestionReportDesk"), "QuestionReportDesk");
const LiveBattleDashboard = adminSafeLazy<any>(() => import("./admin/LiveBattleDashboard"), "LiveBattleDashboard");
const DuplicateQuestionsHubModal = adminSafeLazy<any>(() => import("./admin/DuplicateQuestionsHubModal"), "DuplicateQuestionsHubModal");
const QuestionRecycleBinModal = adminSafeLazy<any>(() => import("./admin/QuestionRecycleBinModal"), "QuestionRecycleBinModal");
const StaffManagementSection = adminSafeLazy<any>(() => import("./admin/StaffManagementSection"), "StaffManagementSection");
const QuestionHealthAuditor = adminSafeLazy<any>(() => import("./admin/QuestionHealthAuditor"), "QuestionHealthAuditor");
const OutdatedQuestionArchiver = adminSafeLazy<any>(() => import("./admin/OutdatedQuestionArchiver"), "OutdatedQuestionArchiver");
const LeaderboardManagerSection = adminSafeLazy<any>(() => import("./admin/LeaderboardManagerSection"), "LeaderboardManagerSection");
const AppConfigMaintenanceSection = adminSafeLazy<any>(() => import("./admin/AppConfigMaintenanceSection"), "AppConfigMaintenanceSection");
const AppConfigurationHub = adminSafeLazy<any>(() => import("./admin/configCenter/AppConfigurationHub"), "AppConfigurationHub");
const StudentCrmHub = adminSafeLazy<any>(() => import("./admin/crm/StudentCrmHub"), "StudentCrmHub");
const AdminFeatureAccessSection = adminSafeLazy<any>(() => import("./admin/AdminFeatureAccessSection").then(m => ({ default: m.AdminFeatureAccessSection })), "AdminFeatureAccessSection");
const PlanManagementDashboard = adminSafeLazy<any>(() => import("./admin/planManagement/PlanManagementDashboard"), "PlanManagementDashboard");
const MonetizationHub = adminSafeLazy<any>(() => import("./admin/monetization/MonetizationHub"), "MonetizationHub");

interface AdminTabProps {
  /** Master theme from App settings (single source of truth). Optional for tests/standalone mounts. */
  themeMode?: AdminThemeMode;
  onCycleTheme?: () => void;
  onSetThemeMode?: (mode: AdminThemeMode) => void;
  userProfile: UserProfile | null;
  initialSection?: string;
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
  onShowManageQuestions: () => void;
  onShowAIImport?: () => void;
  onShowHTMLImport?: () => void;
  onShowManagePYQVault?: () => void;
  onShowManageLiveTests?: () => void;
  onShowManageExamCategories: () => void;
  onShowManageBanners?: () => void;
  onExitAdmin?: () => void;
  onDeleteSubject?: (subjectId: string) => Promise<void>;
  onDeleteChapter?: (chapterId: string) => Promise<void>;
  onDeleteSubTopic?: (subTopicId: string) => Promise<void>;
  onEditSubTopic?: (subTopic: SubTopic) => Promise<void> | void;
  onBulkDeleteQuestions?: (questionIds: string[]) => Promise<void> | void;
  onLogout?: () => void;
}

export type AdminPillar =
  | "dashboard"
  | "academic"
  | "tests"
  | "editorial"
  | "revenue"
  | "ai"
  | "system";

export type AdminGroupSection =
  | AdminPillar
  | "syllabus"
  | "questions"
  | "content-health"
  | "outdated-archiver"
  | "approval"
  | "staff"
  | "content"
  | "users"
  | "supabase"
  | "diagnostics"
  | "crashes"
  | "integrations"
  | "backup"
  | "settings";

function resolvePillarAndSubTab(input: string | null): { pillar: AdminPillar; subTab?: string } {
  if (!input) return { pillar: "dashboard", subTab: "overview" };
  const raw = input.toLowerCase().trim();

  switch (raw) {
    case "syllabus":
      return { pillar: "academic", subTab: "syllabus" };
    case "questions":
      return { pillar: "academic", subTab: "questions" };
    case "content-health":
    case "outdated-archiver":
    case "archiver":
      return { pillar: "academic", subTab: "qa" };
    case "approval":
      return { pillar: "academic", subTab: "qa" };
    case "tests":
    case "mocks":
      return { pillar: "tests", subTab: "mock" };
    case "battle":
    case "battles":
      return { pillar: "tests", subTab: "battle" };
    case "content":
    case "news":
    case "articles":
      return { pillar: "editorial", subTab: "news" };
    case "banners":
      return { pillar: "editorial", subTab: "banners" };
    case "users":
    case "students":
      return { pillar: "editorial", subTab: "directory" };
    case "reports":
    case "doubts":
      return { pillar: "editorial", subTab: "doubts" };
    case "staff":
    case "team":
      return { pillar: "system", subTab: "staff" };
    case "supabase":
    case "database":
      return { pillar: "system", subTab: "features" };
    case "diagnostics":
    case "crashes":
      return { pillar: "system", subTab: "crashes" };
    case "integrations":
    case "ai":
    case "tokens":
      return { pillar: "ai", subTab: "tokens" };
    case "backup":
    case "backups":
      return { pillar: "system", subTab: "backups" };
    case "settings":
    case "features":
      return { pillar: "system", subTab: "features" };
    case "revenue":
    case "vip":
    case "premium":
    case "payments":
    case "payment":
    case "orders":
      return { pillar: "revenue" };
    case "academic":
    case "editorial":
    case "system":
    case "dashboard":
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
        return { pillar: "system" as AdminPillar, subTab: "features" };
      }
      if (p.includes("/admin/news") || h.includes("#admin/news")) {
        return { pillar: "editorial" as AdminPillar, subTab: "news" };
      }
      if (p.includes("/admin/content-health") || h.includes("#admin/content-health")) {
        return { pillar: "academic" as AdminPillar, subTab: "qa" };
      }
      if (p.includes("/admin/outdated") || h.includes("#admin/outdated")) {
        return { pillar: "academic" as AdminPillar, subTab: "qa" };
      }
      if (p.includes("/admin/syllabus") || h.includes("#admin/syllabus")) {
        return { pillar: "academic" as AdminPillar, subTab: "syllabus" };
      }
    }
    return { pillar: "dashboard" as AdminPillar, subTab: "overview" };
  }, []);

  const [activePillar, setActivePillar] = React.useState<AdminPillar>(initialNav.pillar);

  // Subtabs per pillar (clean, shallow hierarchy)
  const [subTabDashboard, setSubTabDashboard] = React.useState<"overview" | "analytics">(
    initialNav.pillar === "dashboard" && initialNav.subTab === "analytics" ? "analytics" : "overview"
  );
  const [subTabAcademic, setSubTabAcademic] = React.useState<"syllabus" | "questions" | "import" | "qa">(
    initialNav.pillar === "academic" && initialNav.subTab ? (initialNav.subTab as any) : "syllabus"
  );
  const [activeQATool, setActiveQATool] = React.useState<"duplicate" | "health" | "outdated" | "recycle" | "bulk">(() => {
    const raw = (props.initialSection || (typeof window !== "undefined" ? window.location.pathname : "")).toLowerCase();
    return raw.includes("outdated") || raw.includes("archiver") ? "outdated" : "health";
  });
  const [subTabTests, setSubTabTests] = React.useState<"mock" | "battle">(
    initialNav.pillar === "tests" && initialNav.subTab ? (initialNav.subTab as any) : "mock"
  );
  const [subTabEditorial, setSubTabEditorial] = React.useState<"news" | "banners" | "directory" | "doubts" | "notifications" | "messages" | "current_affairs">(
    initialNav.pillar === "editorial" && initialNav.subTab ? (initialNav.subTab as any) : "news"
  );
  const [notifWorkspaceMode, setNotifWorkspaceMode] = React.useState<"smart" | "broadcast">("smart");
  const [subTabAI, setSubTabAI] = React.useState<"tokens" | "keys">(
    initialNav.pillar === "ai" && initialNav.subTab ? (initialNav.subTab as any) : "tokens"
  );
  const [subTabRevenue, setSubTabRevenue] = React.useState<"hub" | "plans">("hub");
  const [subTabSystem, setSubTabSystem] = React.useState<"features" | "staff" | "crashes" | "backups">(
    initialNav.pillar === "system" && initialNav.subTab ? (initialNav.subTab as any) : "features"
  );
  const [staffOrLeaderboard, setStaffOrLeaderboard] = React.useState<"staff" | "leaderboard">("staff");
  const [featureOrConfig, setFeatureOrConfig] = React.useState<"features" | "ads" | "pdf" | "config" | "config_center">("config_center");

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
  const [showCoachingHierarchyModal, setShowCoachingHierarchyModal] = React.useState(false);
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
  useBackHandler(showCoachingHierarchyModal, () => setShowCoachingHierarchyModal(false));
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
    // Retry any locally-pending MCQ imports (offline/failed cloud syncs) as
    // soon as the admin panel opens, then refresh the pending count.
    import("../lib/mcqImport/commit")
      .then(({ flushPendingQuestionSync }) => flushPendingQuestionSync())
      .then(() => refreshPendingCount())
      .catch(() => {});
    window.addEventListener("disha_cloud_sync_completed", refreshPendingCount);
    return () => {
      active = false;
      window.removeEventListener("disha_cloud_sync_completed", refreshPendingCount);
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
  }, [activePillar, subTabTests]);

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
        canViewEditorial: false,
        canViewRevenue: false,
        canViewAI: false,
        canManageAIKeys: false,
        canViewAppSettings: false,
        canEditAppSettings: false,
        canViewStaffSection: false,
        canViewCrashes: false,
        canViewBackups: false,
        canViewSystem: false,
      };
    }

    const canCreateQ = isSuperAdmin || canCreateQuestions(p);
    const canDeleteQ = isSuperAdmin || canDeleteQuestions(p);
    const canViewContent = isSuperAdmin || hasPermission(p, "content", "view");
    const canViewUsers = isSuperAdmin || hasPermission(p, "users", "view");
    const canViewSupport = isSuperAdmin || hasPermission(p, "support", "view");
    const canViewAppSettings = isSuperAdmin || staffRole === "admin" || hasPermission(p, "system_settings", "view");
    const canEditAppSettings = isSuperAdmin || staffRole === "admin" || canManageSystemSettings(p);
    const canViewStaffSection = isSuperAdmin || staffRole === "admin" || hasPermission(p, "staff", "view") || canManageStaff(p);
    const canViewCrashes = isSuperAdmin || staffRole === "admin" || hasPermission(p, "system_settings", "view");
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
      canSendBroadcasts:
        isSuperAdmin ||
        staffRole === "admin" ||
        staffRole === "content_manager" ||
        hasPermission(p, "support", "manage"),
      canViewEditorial: canViewContent || canViewUsers || canViewSupport,
      canViewRevenue: isSuperAdmin || staffRole === "admin" || staffRole === "finance_manager",
      canViewAI:
        isSuperAdmin ||
        staffRole === "admin" ||
        staffRole === "readonly_analyst" ||
        canManageSystemSettings(p),
      canManageAIKeys: isSuperAdmin || staffRole === "admin" || canManageSystemSettings(p),
      canViewAppSettings,
      canEditAppSettings,
      canViewStaffSection,
      canViewCrashes,
      canViewBackups,
      canViewSystem: canViewAppSettings || canViewStaffSection || canViewCrashes || canViewBackups,
    };
  }, [props.userProfile, isSuperAdmin, staffRole]);

  const handleSelectPillar = (pillar: AdminPillar, subTab?: string) => {
    if (pillar !== "editorial" || (subTab && subTab !== "directory")) {
      setSelectedCrmStudentId(null);
    }
    setActivePillar(pillar);
    if (subTab) {
      if (pillar === "dashboard") setSubTabDashboard(subTab as any);
      if (pillar === "academic") setSubTabAcademic(subTab as any);
      if (pillar === "tests") setSubTabTests(subTab as any);
      if (pillar === "editorial") setSubTabEditorial(subTab as any);
      if (pillar === "revenue") setSubTabRevenue(subTab as any);
      if (pillar === "ai") setSubTabAI(subTab as any);
      if (pillar === "system") setSubTabSystem(subTab as any);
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
    if (dest.featureOrConfig) setFeatureOrConfig(dest.featureOrConfig);
    if (dest.staffOrLeaderboard) setStaffOrLeaderboard(dest.staffOrLeaderboard);
    if (dest.activeQATool) setActiveQATool(dest.activeQATool);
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
    const customQ = props.questionsStore?.customQuestions?.length || 0;
    const editedQ = Object.keys(props.questionsStore?.editedQuestions || {}).length;
    const deletedQ = props.questionsStore?.deletedQuestionIds?.length || 0;
    const customS = (props.questionsStore?.customSubjects || []).filter((s: any) => s?.syncStatus === "pending" || s?.isUserAdded).length;
    const customC = (props.questionsStore?.customChapters || []).filter((c: any) => c?.syncStatus === "pending" || c?.isUserAdded).length;
    const customT = (props.questionsStore?.customTopics || []).filter((t: any) => t?.syncStatus === "pending" || t?.isUserAdded).length;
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
        props.onStoreUpdated(report.updatedStore);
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
    saveUserQuestionsStore(nextStore);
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
    saveUserQuestionsStore(nextStore);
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
    saveUserQuestionsStore(nextStore);
    props.onStoreUpdated?.(nextStore);
    try {
      const { saveSubTopicToSupabase } = await import("../utils/supabaseSyncService");
      const res = await saveSubTopicToSupabase(subTop);
      if (!res.cloudSynced) {
        triggerAdminToast("info", "Saved Locally", res.message);
      }
    } catch {}
  };

  // Structured Pillars & Sub-Sections for Unified Navigation Menu
  const executivePillars: AdminMenuPillarItem[] = React.useMemo(
    () => [
      {
        id: "dashboard",
        shortTitle: "Overview",
        title: "Dashboard",
        subtitle: "Live KPIs, analytics, accuracy heatmap & 21 category matrix",
        icon: LayoutDashboard,
        category: "Workspace",
        subItems: [
          { id: "dashboard:overview", label: "Overview", keywords: "home kpi summary stats", subTab: "overview" },
          { id: "dashboard:analytics", label: "Analytics", keywords: "metrics charts heatmap", subTab: "analytics" },
        ],
      },
      {
        id: "academic",
        shortTitle: "Academic",
        title: "Academic Hub",
        subtitle: "Syllabus tree, question bank, unified import & QA station",
        icon: BookOpen,
        badge: `${totalQuestionsCount}`,
        category: "Workspace",
        subItems: [
          { id: "academic:syllabus", label: "Syllabus Tree", keywords: "subjects chapters topics", subTab: "syllabus" },
          { id: "academic:questions", label: "Question Bank", keywords: "mcq browse edit", subTab: "questions", badge: `${totalQuestionsCount}` },
          ...(rbacPermissions.canCreateQ
            ? [{ id: "academic:import", label: "Import Hub", keywords: "excel csv ai html paste", subTab: "import" }]
            : []),
          { id: "academic:qa:health", label: "Health Auditor", keywords: "qa duplicates audit recycle", subTab: "qa", activeQATool: "health" },
          { id: "academic:qa:outdated", label: "2024–25 Facts", keywords: "outdated archiver", subTab: "qa", activeQATool: "outdated" },
        ],
      },
      {
        id: "tests",
        shortTitle: "Tests",
        title: "Tests & Battles",
        subtitle: "Mock test series, PYQ vault, coaching & live battle arena",
        icon: Trophy,
        badge: testsStats.liveActiveCount > 0 ? `${testsStats.liveActiveCount} Live` : undefined,
        category: "Exams & Community",
        subItems: [
          { id: "tests:mock", label: "Mocks, PYQ & Coaching", keywords: "live tests pyq vault institutes", subTab: "mock" },
          {
            id: "tests:battle",
            label: "Live Battle Arena",
            keywords: "1v1 duel room",
            subTab: "battle",
            isLive: testsStats.liveActiveCount > 0,
          },
        ],
      },
      {
        id: "editorial",
        shortTitle: "Community",
        title: "Editorial & Users",
        subtitle: "Articles CMS, app banners, students, doubt desk & broadcasts",
        icon: Users,
        category: "Exams & Community",
        subItems: [
          ...(rbacPermissions.canViewContent
            ? [
                { id: "editorial:news", label: "Articles", keywords: "news blog seo cms", subTab: "news" },
                { id: "editorial:banners", label: "Banners", keywords: "carousel promo", subTab: "banners" },
              ]
            : []),
          ...(rbacPermissions.canViewUsers
            ? [{ id: "editorial:directory", label: "Students", keywords: "crm profiles users", subTab: "directory" }]
            : []),
          ...(rbacPermissions.canViewSupport
            ? [{ id: "editorial:doubts", label: "Doubts Desk", keywords: "reports flags", subTab: "doubts" }]
            : []),
          ...(rbacPermissions.canSendBroadcasts
            ? [{ id: "editorial:notifications", label: "Alerts & Push", keywords: "broadcast notifications", subTab: "notifications" }]
            : []),
          ...(rbacPermissions.canViewSupport
            ? [{ id: "editorial:messages", label: "Inbox", keywords: "messages contact", subTab: "messages" }]
            : []),
        ],
      },
      {
        id: "revenue",
        shortTitle: "Revenue",
        title: "VIP & Payments",
        subtitle: "Cashfree gateway, plans, UPI orders, revenue & manual VIP grants",
        icon: CreditCard,
        category: "Exams & Community",
        subItems: [
          { id: "revenue:hub", label: "Payments & Orders", keywords: "cashfree upi monetization", subTab: "hub" },
          { id: "revenue:plans", label: "VIP & Plans", keywords: "pricing subscriptions grant", subTab: "plans" },
        ],
      },
      {
        id: "ai",
        shortTitle: "Disha AI",
        title: "Disha AI Engine",
        subtitle: "Real-time token analytics & Gemini API key rotation",
        icon: Bot,
        category: "AI & System",
        subItems: [
          { id: "ai:tokens", label: "AI Analytics", keywords: "tokens cost usage", subTab: "tokens" },
          ...(rbacPermissions.canManageAIKeys
            ? [{ id: "ai:keys", label: "API Keys", keywords: "gemini rotation vault", subTab: "keys" }]
            : []),
        ],
      },
      {
        id: "system",
        shortTitle: "System",
        title: "Cloud & System",
        subtitle: "Supabase database, feature toggles, staff RBAC & backups",
        icon: Settings,
        category: "AI & System",
        subItems: [
          ...(rbacPermissions.canViewAppSettings
            ? [
                {
                  id: "system:features:config_center",
                  label: "Config Center",
                  keywords: "app settings remote config",
                  subTab: "features",
                  featureOrConfig: "config_center" as const,
                },
              ]
            : []),
          ...(rbacPermissions.canEditAppSettings
            ? [
                {
                  id: "system:features:features",
                  label: "Feature Toggles",
                  keywords: "flags switch",
                  subTab: "features",
                  featureOrConfig: "features" as const,
                },
                {
                  id: "system:features:ads",
                  label: "AdMob Ads",
                  keywords: "google ads monetization units",
                  subTab: "features",
                  featureOrConfig: "ads" as const,
                },
                {
                  id: "system:features:pdf",
                  label: "PDF Control",
                  keywords: "export watermark",
                  subTab: "features",
                  featureOrConfig: "pdf" as const,
                },
                {
                  id: "system:features:config",
                  label: "App Version",
                  keywords: "maintenance update",
                  subTab: "features",
                  featureOrConfig: "config" as const,
                },
              ]
            : []),
          ...(rbacPermissions.canViewStaffSection
            ? [
                {
                  id: "system:staff:staff",
                  label: "Staff & RBAC",
                  keywords: "roles permissions team",
                  subTab: "staff",
                  staffOrLeaderboard: "staff" as const,
                },
                {
                  id: "system:staff:leaderboard",
                  label: "Leaderboard",
                  keywords: "ranks rewards",
                  subTab: "staff",
                  staffOrLeaderboard: "leaderboard" as const,
                },
              ]
            : []),
          ...(rbacPermissions.canViewCrashes
            ? [{ id: "system:crashes", label: "Crash Reports", keywords: "diagnostics errors logs", subTab: "crashes" }]
            : []),
          ...(rbacPermissions.canViewBackups
            ? [{ id: "system:backups", label: "Backup & Export", keywords: "restore json supabase", subTab: "backups" }]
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
        return subTabAcademic === "qa"
          ? `academic:qa:${activeQATool === "outdated" ? "outdated" : "health"}`
          : `academic:${subTabAcademic}`;
      case "tests":
        return `tests:${subTabTests}`;
      case "editorial":
        return `editorial:${subTabEditorial}`;
      case "revenue":
        return `revenue:${subTabRevenue}`;
      case "ai":
        return `ai:${subTabAI}`;
      case "system":
        if (subTabSystem === "features") return `system:features:${featureOrConfig}`;
        if (subTabSystem === "staff") return `system:staff:${staffOrLeaderboard}`;
        return `system:${subTabSystem}`;
      default:
        return "dashboard:overview";
    }
  }, [
    activePillar,
    subTabDashboard,
    subTabAcademic,
    activeQATool,
    subTabTests,
    subTabEditorial,
    subTabRevenue,
    subTabAI,
    subTabSystem,
    featureOrConfig,
    staffOrLeaderboard,
  ]);

  const visiblePillars = React.useMemo(() => {
    const allowed: Record<AdminPillar, boolean> = {
      dashboard: true,
      academic: rbacPermissions.canViewAcademic,
      tests: rbacPermissions.canViewTests,
      editorial: rbacPermissions.canViewEditorial,
      revenue: rbacPermissions.canViewRevenue,
      ai: rbacPermissions.canViewAI,
      system: rbacPermissions.canViewSystem,
    };
    return executivePillars.filter((p) => allowed[p.id]);
  }, [executivePillars, rbacPermissions]);

  const isActivePillarAllowed = React.useMemo(
    () => visiblePillars.some((p) => p.id === activePillar),
    [visiblePillars, activePillar]
  );

  React.useEffect(() => {
    if (activePillar === "academic" && subTabAcademic === "import" && !rbacPermissions.canCreateQ) {
      setSubTabAcademic("syllabus");
    }
  }, [activePillar, subTabAcademic, rbacPermissions.canCreateQ]);

  React.useEffect(() => {
    if (activePillar !== "editorial") return;
    const editorialAllowed: Record<typeof subTabEditorial, boolean> = {
      news: rbacPermissions.canViewContent,
      banners: rbacPermissions.canViewContent,
      directory: rbacPermissions.canViewUsers,
      doubts: rbacPermissions.canViewSupport,
      notifications: rbacPermissions.canSendBroadcasts,
      messages: rbacPermissions.canViewSupport,
      current_affairs: rbacPermissions.canViewContent,
    };
    if (!editorialAllowed[subTabEditorial]) {
      const firstAllowed = (Object.keys(editorialAllowed) as Array<typeof subTabEditorial>).find(
        (key) => editorialAllowed[key]
      );
      if (firstAllowed) setSubTabEditorial(firstAllowed);
    }
  }, [activePillar, subTabEditorial, rbacPermissions]);

  React.useEffect(() => {
    if (activePillar === "ai" && subTabAI === "keys" && !rbacPermissions.canManageAIKeys) {
      setSubTabAI("tokens");
    }
  }, [activePillar, subTabAI, rbacPermissions.canManageAIKeys]);

  React.useEffect(() => {
    if (activePillar !== "system") return;
    const systemAllowed: Record<typeof subTabSystem, boolean> = {
      features: rbacPermissions.canViewAppSettings,
      staff: rbacPermissions.canViewStaffSection,
      crashes: rbacPermissions.canViewCrashes,
      backups: rbacPermissions.canViewBackups,
    };
    if (!systemAllowed[subTabSystem]) {
      const firstAllowed = (Object.keys(systemAllowed) as Array<typeof subTabSystem>).find(
        (key) => systemAllowed[key]
      );
      if (firstAllowed) setSubTabSystem(firstAllowed);
    }
  }, [activePillar, subTabSystem, rbacPermissions]);

  const currentPillarMeta = visiblePillars.find((p) => p.id === activePillar) || visiblePillars[0] || executivePillars[0];
  const currentSubItemLabel = React.useMemo(() => {
    const match = currentPillarMeta.subItems.find((s) => s.id === activeSubItemId);
    return match?.label || currentPillarMeta.shortTitle;
  }, [currentPillarMeta, activeSubItemId]);

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#130E26] text-slate-900 dark:text-slate-50 font-sans selection:bg-[#7045D8] selection:text-white transition-colors duration-200">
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
          className={`sticky top-0 z-30 bg-white/95 dark:bg-[#130E26]/95 backdrop-blur-sm border-b border-slate-200 dark:border-[#31275E] pt-[env(safe-area-inset-top,0px)] transition-shadow duration-200 ${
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
                className="lg:hidden group relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-slate-200/90 dark:border-[#3A2F66] bg-white/90 dark:bg-[#1B1536]/90 text-slate-700 dark:text-slate-100 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_16px_rgba(15,23,42,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.25),0_8px_18px_rgba(0,0,0,0.18)] transition-ui duration-150 cursor-pointer hover:-translate-y-[1px] hover:border-slate-300 dark:hover:border-[#5B4A93] hover:bg-white dark:hover:bg-[#211A40] active:translate-y-0 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#130E26]"
              >
                <span className="absolute inset-0 rounded-[14px] bg-gradient-to-b from-white/70 to-transparent dark:from-white/[0.06] pointer-events-none" aria-hidden="true" />
                <span className="relative flex flex-col items-start justify-center gap-[3px]" aria-hidden="true">
                  <span className={`h-[1.75px] rounded-full bg-current transition-ui duration-150 ${isSidebarOpen ? "w-4" : "w-4"}`} />
                  <span className={`h-[1.75px] rounded-full bg-current/80 transition-ui duration-150 ${isSidebarOpen ? "w-3" : "w-3"}`} />
                  <span className={`h-[1.75px] rounded-full bg-current/60 transition-ui duration-150 ${isSidebarOpen ? "w-4" : "w-2.5"}`} />
                </span>
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h1 className="font-semibold text-[15px] sm:text-base tracking-tight text-slate-900 dark:text-white truncate">
                    {currentPillarMeta.title}
                  </h1>
                  <span className="text-slate-300 dark:text-slate-600 text-xs shrink-0">/</span>
                  <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {currentSubItemLabel}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden md:block">
                  {currentPillarMeta.subtitle}
                </p>
              </div>
            </div>

            {/* Right: actions */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {rbacPermissions.canSyncCloud && (
                <button
                  type="button"
                  onClick={handleSyncInit}
                  className={`relative flex items-center gap-1.5 h-10 px-2.5 sm:px-3 rounded-xl text-sm font-medium transition-colors active:scale-95 cursor-pointer ${
                    pendingSyncCount > 0
                      ? "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/50"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B1536]"
                  }`}
                  title={pendingSyncCount > 0 ? `Push ${pendingSyncCount} pending local item(s) to Supabase` : "Sync to Supabase Cloud"}
                  aria-label="Cloud Sync"
                >
                  <RefreshCw className={`w-4 h-4 shrink-0 ${syncProgress && syncProgress.status === "syncing" ? "animate-spin" : ""}`} />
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
                  className="flex items-center gap-1 h-10 pl-1 pr-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1B1536] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
                  aria-label="Admin Account Menu"
                  aria-expanded={isAdminMenuOpen}
                >
                  <div className="w-7 h-7 rounded-full bg-[#7045D8] text-white flex items-center justify-center font-semibold text-xs">
                    {(props.userProfile?.name?.charAt(0) || "A").toUpperCase()}
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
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
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-[#31275E] mb-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {props.userProfile?.name || "Administrator"}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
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
                        className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#241D48] rounded-xl flex items-center gap-2 cursor-pointer"
                      >
                        <Home className="w-3.5 h-3.5 text-[#7045D8] dark:text-[#A78BFA]" />
                        <span>Student App</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleAdminSignOut}
                      className="w-full text-left px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-xl flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </header>

        <AdminQuotaAlert />

        {/* MAIN SCROLLABLE CONTENT */}
        <main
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
                  subTabTests,
                  subTabEditorial,
                  subTabAI,
                  subTabRevenue,
                  subTabSystem,
                  featureOrConfig,
                  staffOrLeaderboard,
                ].join(":")}
                {...safeEnterExit(8)}
                transition={{ duration: motionTokens.duration.normal, ease: motionTokens.easing.smooth }}
                className="space-y-5"
              >

            {/* ============================================================== */}
            {/* RBAC ACCESS GUARD FOR DIRECT URL / RESTRICTED PILLARS          */}
            {/* ============================================================== */}
            {!isActivePillarAllowed && (
              <div className="bg-white dark:bg-[#1B1536] rounded-[20px] p-6 sm:p-8 border border-rose-200 dark:border-rose-900/50 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                  <ShieldAlert className="w-6 h-6" />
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
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#7045D8] hover:bg-[#5B32BF] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>Return to Overview</span>
                </button>
              </div>
            )}

            {/* ============================================================== */}
            {/* PILLAR 1: DASHBOARD & METRICS                                  */}
            {/* ============================================================== */}
            {activePillar === "dashboard" && isActivePillarAllowed && (
              <div className="space-y-4">
                {/* 2-Column Segmented Tab Bar (Mobile & Desktop Friendly) */}
                <div className="grid grid-cols-2 gap-1 p-1 bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E]">
                  {[
                    { id: "overview", label: "Overview" },
                    { id: "analytics", label: "Analytics" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSubTabDashboard(tab.id as any)}
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition-ui cursor-pointer truncate ${
                        subTabDashboard === tab.id
                          ? "bg-[#7045D8] text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#241D48]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <React.Suspense fallback={<AdminSectionLoader type="page" title="Loading Dashboard..." />}>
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
                        handleSelectPillar("editorial", "directory");
                      }}
                      onNavigateSection={(section: string) => {
                        const map: Record<string, [AdminPillar, string?]> = {
                          dashboard: ["dashboard", "overview"],
                          analytics: ["dashboard", "analytics"],
                          activity: ["dashboard", "analytics"],
                          curriculum: ["academic", "syllabus"],
                          health: ["academic", "qa"],
                          users: ["editorial", "directory"],
                          banners: ["editorial", "banners"],
                          news: ["editorial", "news"],
                          messages: ["editorial", "messages"],
                          tests: ["tests", "mock"],
                          battle: ["tests", "battle"],
                          "ai-api": ["ai", rbacPermissions.canManageAIKeys ? "keys" : "tokens"],
                        };
                        const target = map[section] || ["dashboard", "overview"];
                        if (!visiblePillars.some((p) => p.id === target[0])) {
                          triggerAdminToast("info", "Access Restricted", "Your role does not have access to that section.");
                          return;
                        }
                        handleSelectPillar(target[0], target[1]);
                      }}
                    />
                  )}
                  {subTabDashboard === "analytics" && (
                    <AdminAnalyticsDashboard
                      subjects={combinedSubjectsList}
                      onNavigateSection={(section: string) => {
                        const map: Record<string, [any, string?]> = {
                          reports: ["editorial", "doubts"],
                          doubts: ["editorial", "doubts"],
                          questions: ["academic", "questions"],
                          students: ["editorial", "directory"],
                          users: ["editorial", "directory"],
                          tests: ["tests", "mock"],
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
            {/* PILLAR 2: ACADEMIC HUB                                         */}
            {/* ============================================================== */}
            {activePillar === "academic" && isActivePillarAllowed && (
              <div className="space-y-4">
                {/* Segmented Tab Bar (Mobile & Desktop Friendly) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E]">
                  {[
                    { id: "syllabus", label: "Syllabus", icon: Layers, allowed: true },
                    { id: "questions", label: "Questions", icon: Database, allowed: true },
                    { id: "import", label: "Import", icon: Upload, allowed: rbacPermissions.canCreateQ },
                    { id: "qa", label: "Health", icon: Stethoscope, allowed: true },
                  ]
                    .filter((tab) => tab.allowed)
                    .map((tab) => {
                    const Icon = tab.icon;
                    const isActive = subTabAcademic === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => React.startTransition(() => setSubTabAcademic(tab.id as any))}
                        className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-ui cursor-pointer ${
                          isActive
                            ? "bg-[#7045D8] text-white shadow-xs"
                            : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#241D48]"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* 1. Syllabus Tree */}
                {subTabAcademic === "syllabus" && (
                  <React.Suspense fallback={<AdminSectionLoader type="tree" title="Loading Syllabus Tree..." />}>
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

                {/* 2. Question Bank */}
                {subTabAcademic === "questions" && (
                  <div className="space-y-4">
                    <div className="bg-white dark:bg-[#1B1536] rounded-[20px] p-4 border border-slate-200 dark:border-[#31275E] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                          <Database className="w-4.5 h-4.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                              Question Bank
                            </h2>
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] shrink-0">
                              {totalQuestionsCount.toLocaleString()} MCQs
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {combinedSubjectsList.length} subjects · {combinedChaptersList.length} chapters
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={props.onShowManageQuestions}
                          className="h-9 px-3.5 bg-[#7045D8] hover:bg-[#5B32BF] text-white text-xs font-bold rounded-xl transition-ui flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>Browse &amp; Edit</span>
                        </button>

                        {rbacPermissions.canCreateQ && (
                          <button
                            type="button"
                            onClick={() => props.onShowAddQuestions(undefined, undefined, undefined, "paste")}
                            className="h-9 px-3.5 bg-slate-100 dark:bg-[#241D48] hover:bg-slate-200 dark:hover:bg-[#31275E] text-slate-900 dark:text-white border border-slate-200 dark:border-[#31275E] text-xs font-bold rounded-xl transition-ui flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                          >
                            <PlusCircle className="w-3.5 h-3.5 text-[#7045D8] dark:text-[#A78BFA]" />
                            <span>Add MCQ</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Subject Distribution */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {combinedSubjectsList.map((subj) => {
                        const stats = subjectStatsMap.get(subj.id) || { chapterCount: 0, questionCount: 0 };
                        return (
                          <div
                            key={subj.id}
                            className="p-3.5 rounded-[20px] bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate font-hindi">
                                {subj.hindiName || subj.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {stats.chapterCount} chapters · {stats.questionCount.toLocaleString()} MCQs
                              </p>
                            </div>
                            {rbacPermissions.canCreateQ && (
                              <button
                                type="button"
                                onClick={() => props.onShowAddQuestions(undefined, undefined, subj.id, "paste")}
                                className="h-8 px-2.5 rounded-lg bg-[#7045D8]/10 hover:bg-[#7045D8] text-[#7045D8] hover:text-white dark:text-[#A78BFA] text-[11px] font-bold transition-colors shrink-0 cursor-pointer"
                              >
                                + Add
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 3. Unified Import Hub */}
                {subTabAcademic === "import" && rbacPermissions.canCreateQ && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="bg-white dark:bg-[#1B1536] rounded-[20px] p-4 border border-slate-200 dark:border-[#31275E] flex flex-col justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <FileSpreadsheet className="w-5 h-5" />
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

                    <div className="bg-white dark:bg-[#1B1536] rounded-[20px] p-4 border border-slate-200 dark:border-[#31275E] flex flex-col justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                          <Sparkles className="w-5 h-5" />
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
                        className="w-full h-9 rounded-xl bg-[#7045D8] hover:bg-[#5B32BF] text-white font-bold text-xs transition-ui active:scale-95 cursor-pointer"
                      >
                        Launch AI Parser
                      </button>
                    </div>

                    <div className="bg-white dark:bg-[#1B1536] rounded-[20px] p-4 border border-slate-200 dark:border-[#31275E] flex flex-col justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <FileCode className="w-5 h-5" />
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

                    <div className="bg-white dark:bg-[#1B1536] rounded-[20px] p-4 border border-slate-200 dark:border-[#31275E] flex flex-col justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#241D48] text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                          <PlusCircle className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Quick Paste</h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            Paste formatted lines or author individual MCQs.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => props.onShowAddQuestions(undefined, undefined, undefined, "paste")}
                        className="w-full h-9 rounded-xl bg-slate-800 dark:bg-[#241D48] hover:bg-slate-900 text-white font-bold text-xs transition-ui active:scale-95 cursor-pointer"
                      >
                        Quick Add MCQ
                      </button>
                    </div>
                  </div>
                )}

                {/* 4. Content QA & Health Station */}
                {subTabAcademic === "qa" && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white dark:bg-[#1B1536] p-2.5 rounded-[20px] border border-slate-200 dark:border-[#31275E]">
                      {/* View Switcher */}
                      <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#130E26] rounded-xl">
                        <button
                          type="button"
                          onClick={() => setActiveQATool("health")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-ui flex items-center justify-center gap-1.5 cursor-pointer ${
                            activeQATool === "health"
                              ? "bg-[#7045D8] text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          <Activity className="w-3.5 h-3.5" />
                          <span>Health Auditor</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveQATool("outdated")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-ui flex items-center justify-center gap-1.5 cursor-pointer ${
                            activeQATool === "outdated"
                              ? "bg-[#7045D8] text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          <CalendarClock className="w-3.5 h-3.5 text-amber-500" />
                          <span>2024–25 Facts</span>
                        </button>
                      </div>

                      {/* Utility Actions */}
                      <div className="grid grid-cols-3 sm:flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowDuplicateHubModal(true)}
                          className="h-8 px-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-amber-700 dark:text-amber-300 text-[11px] font-bold rounded-xl transition-ui cursor-pointer flex items-center justify-center gap-1 truncate"
                        >
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Duplicates</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowRecycleBinModal(true)}
                          className="h-8 px-2.5 bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/50 text-sky-700 dark:text-sky-300 text-[11px] font-bold rounded-xl transition-ui cursor-pointer flex items-center justify-center gap-1 truncate"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Bin ({props.questionsStore?.recycleBinQuestions?.length || 0})</span>
                        </button>

                        {rbacPermissions.canDeleteQ && (
                          <button
                            type="button"
                            onClick={() => setShowBulkDeleteModal(true)}
                            className="h-8 px-2.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-[11px] font-bold rounded-xl transition-ui cursor-pointer flex items-center justify-center gap-1 truncate"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">Bulk Del</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {activeQATool === "health" && (
                      <React.Suspense fallback={<AdminSectionLoader type="cards" title="Auditing Content Health..." />}>
                        <QuestionHealthAuditor
                          chapters={combinedChaptersList}
                          subjects={combinedSubjectsList}
                          questionsStore={props.questionsStore}
                          onStoreUpdated={props.onStoreUpdated}
                        />
                      </React.Suspense>
                    )}

                    {activeQATool === "outdated" && (
                      <React.Suspense fallback={<AdminSectionLoader type="cards" title="Checking Outdated Facts..." />}>
                        <OutdatedQuestionArchiver
                          chapters={combinedChaptersList}
                          subjects={combinedSubjectsList}
                          questionsStore={props.questionsStore}
                          onStoreUpdated={props.onStoreUpdated}
                        />
                      </React.Suspense>
                    )}
                  </div>
                )}

              </div>
            )}

            {/* ============================================================== */}
            {/* PILLAR 3: TESTS & BATTLE ARENA                                 */}
            {/* ============================================================== */}
            {activePillar === "tests" && isActivePillarAllowed && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs self-start">
                    <button
                      onClick={() => setSubTabTests("mock")}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-ui cursor-pointer ${
                        subTabTests === "mock"
                          ? "bg-[#7045D8] text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#241D48]"
                      }`}
                    >
                      <Timer className="w-3.5 h-3.5" />
                      <span>Mocks, PYQ &amp; Coaching</span>
                    </button>

                    <button
                      onClick={() => setSubTabTests("battle")}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-ui cursor-pointer ${
                        subTabTests === "battle"
                          ? "bg-[#7045D8] text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#241D48]"
                      }`}
                    >
                      <Swords className="w-3.5 h-3.5" />
                      <span>Live Battle Arena</span>
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    </button>
                  </div>
                </div>

                {subTabTests === "battle" ? (
                  <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading Battle Telemetry..." />}>
                    <LiveBattleDashboard />
                  </React.Suspense>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
                    <div className="bg-white dark:bg-[#1B1536] rounded-[20px] p-5 border border-slate-200 dark:border-[#31275E] shadow-xs flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-start justify-between">
                          <div className="w-11 h-11 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                            <Timer className="w-5.5 h-5.5" />
                          </div>
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400">
                            {testsStats.liveActiveCount} Active
                          </span>
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Live Mock Tests</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                            Timed full-length exams with state ranking &amp; RPSC negative marking.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-slate-100 dark:border-[#31275E] text-xs flex justify-between">
                          <span className="text-slate-500 dark:text-slate-400">Total Series:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{testsStats.liveTestsTotal} Tests</span>
                        </div>
                      </div>
                      <button
                        onClick={props.onShowManageLiveTests}
                        className="mt-5 w-full py-2.5 rounded-xl bg-[#7045D8] hover:bg-[#5B32BF] text-white font-bold text-xs transition-ui active:scale-95 cursor-pointer min-h-[40px]"
                      >
                        Manage Live Tests
                      </button>
                    </div>

                    <div className="bg-white dark:bg-[#1B1536] rounded-[20px] p-5 border border-slate-200 dark:border-[#31275E] shadow-xs flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-start justify-between">
                          <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                            <Archive className="w-5.5 h-5.5" />
                          </div>
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                            {testsStats.pyqTotal} Papers
                          </span>
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">PYQ Paper Vault</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                            Official RPSC RAS, REET, Patwar &amp; Grade papers with answer keys.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-slate-100 dark:border-[#31275E] text-xs flex justify-between">
                          <span className="text-slate-500 dark:text-slate-400">Total MCQs:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{testsStats.pyqQuestionsTotal} MCQs</span>
                        </div>
                      </div>
                      <button
                        onClick={props.onShowManagePYQVault}
                        className="mt-5 w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition-ui active:scale-95 cursor-pointer min-h-[40px]"
                      >
                        Manage PYQ Vault
                      </button>
                    </div>

                    <div className="bg-white dark:bg-[#1B1536] rounded-[20px] p-5 border border-slate-200 dark:border-[#31275E] shadow-xs flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-start justify-between">
                          <div className="w-11 h-11 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center">
                            <Building2 className="w-5.5 h-5.5" />
                          </div>
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            Multi-Tenant
                          </span>
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Coaching Hierarchy</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                            Manage coaching institutes, student batches &amp; private test series.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-slate-100 dark:border-[#31275E] text-xs flex justify-between">
                          <span className="text-slate-500 dark:text-slate-400">Status:</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">Active</span>
                        </div>
                      </div>
                      <button
                        onClick={() => setShowCoachingHierarchyModal(true)}
                        className="mt-5 w-full py-2.5 rounded-xl bg-slate-800 dark:bg-[#241D48] hover:bg-slate-900 text-white font-bold text-xs transition-ui active:scale-95 cursor-pointer min-h-[40px]"
                      >
                        Manage Institutes
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* PILLAR 4: EDITORIAL & LEARNERS                                 */}
            {/* ============================================================== */}
            {activePillar === "editorial" && isActivePillarAllowed && (
              <div className="space-y-4">
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1 p-1 bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E]">
                  {[
                    { id: "news", label: "Articles", icon: Newspaper, allowed: rbacPermissions.canViewContent },
                    { id: "current_affairs", label: "Current Affairs", icon: CalendarClock, allowed: rbacPermissions.canViewContent },
                    { id: "banners", label: "Banners", icon: ImageIcon, allowed: rbacPermissions.canViewContent },
                    { id: "directory", label: "Students", icon: Users, allowed: rbacPermissions.canViewUsers },
                    { id: "doubts", label: "Doubts", icon: HelpCircle, allowed: rbacPermissions.canViewSupport },
                    { id: "notifications", label: "Alerts", icon: Bell, allowed: rbacPermissions.canSendBroadcasts },
                    { id: "messages", label: "Inbox", icon: Mail, allowed: rbacPermissions.canViewSupport }
                  ]
                    .filter((tab) => tab.allowed)
                    .map((tab) => {
                      const Icon = tab.icon;
                      const isActive = subTabEditorial === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSubTabEditorial(tab.id as any)}
                          className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-ui cursor-pointer ${
                            isActive
                              ? "bg-[#7045D8] text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#241D48]"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{tab.label}</span>
                        </button>
                      );
                    })}
                </div>

                <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading Community Tools..." />}>
                  {subTabEditorial === "news" && rbacPermissions.canViewContent && (
                    <AdminNewsSection onBackToAdmin={() => handleSelectPillar("dashboard")} />
                  )}
                  {subTabEditorial === "current_affairs" && rbacPermissions.canViewContent && (
                    <AdminCurrentAffairsSection />
                  )}
                  {subTabEditorial === "banners" && rbacPermissions.canViewContent && (
                    <AdminBannerManagementSection />
                  )}
                  {subTabEditorial === "directory" && rbacPermissions.canViewUsers && (
                    <StudentCrmHub
                      userProfile={props.userProfile}
                      adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"}
                      initialStudentId={selectedCrmStudentId}
                      onStudentCleared={() => setSelectedCrmStudentId(null)}
                    />
                  )}
                  {subTabEditorial === "doubts" && rbacPermissions.canViewSupport && (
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
                  )}
                  {subTabEditorial === "notifications" && rbacPermissions.canSendBroadcasts && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:inline-flex p-1 rounded-xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E]">
                        <button
                          type="button"
                          onClick={() => setNotifWorkspaceMode("smart")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-ui cursor-pointer ${
                            notifWorkspaceMode === "smart"
                              ? "bg-[#7045D8] text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          Smart Manager
                        </button>
                        <button
                          type="button"
                          onClick={() => setNotifWorkspaceMode("broadcast")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-ui cursor-pointer ${
                            notifWorkspaceMode === "broadcast"
                              ? "bg-[#7045D8] text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          Quick Broadcast
                        </button>
                      </div>
                      {notifWorkspaceMode === "smart" ? (
                        <SmartNotificationHub adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"} />
                      ) : (
                        <AdminNotificationBroadcastSection />
                      )}
                    </div>
                  )}
                  {subTabEditorial === "messages" && rbacPermissions.canViewSupport && (
                    <AdminMessagesSection onBackToAdmin={() => handleSelectPillar("dashboard")} />
                  )}
                </React.Suspense>
              </div>
            )}

            {/* ============================================================== */}
            {/* PILLAR 5: DISHA AI ENGINE                                      */}
            {/* ============================================================== */}
            {activePillar === "ai" && isActivePillarAllowed && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-1 p-1 bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E] max-w-sm">
                  <button
                    type="button"
                    onClick={() => setSubTabAI("tokens")}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-ui cursor-pointer ${
                      subTabAI === "tokens"
                        ? "bg-[#7045D8] text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#241D48]"
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                    <span>Analytics</span>
                  </button>
                  {rbacPermissions.canManageAIKeys && (
                    <button
                      type="button"
                      onClick={() => setSubTabAI("keys")}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-ui cursor-pointer ${
                        subTabAI === "keys"
                          ? "bg-[#7045D8] text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#241D48]"
                      }`}
                    >
                      <Cpu className="w-3.5 h-3.5 shrink-0" />
                      <span>API Keys</span>
                    </button>
                  )}
                </div>

                <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading Disha AI..." />}>
                  {subTabAI === "keys" && rbacPermissions.canManageAIKeys ? (
                    <AIApiManagementSection />
                  ) : (
                    <DishaAIDashboard />
                  )}
                </React.Suspense>
              </div>
            )}

            {/* ============================================================== */}
            {/* PILLAR: VIP & PAYMENTS (PLAN MANAGEMENT & CASHFREE COMMAND)     */}
            {/* ============================================================== */}
            {activePillar === "revenue" && isActivePillarAllowed && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-1 p-1 bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E]">
                  <button
                    onClick={() => setSubTabRevenue("hub")}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold transition-ui cursor-pointer ${
                      subTabRevenue === "hub"
                        ? "bg-[#7045D8] text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Payments</span>
                  </button>
                  <button
                    onClick={() => setSubTabRevenue("plans")}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold transition-ui cursor-pointer ${
                      subTabRevenue === "plans"
                        ? "bg-[#7045D8] text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
                    }`}
                  >
                    <Crown className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">VIP &amp; Plans</span>
                  </button>
                </div>

                {subTabRevenue === "hub" ? (
                  <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading Monetization Suite..." />}>
                    <MonetizationHub
                      adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"}
                    />
                  </React.Suspense>
                ) : (
                  <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading Plan Management..." />}>
                    <PlanManagementDashboard
                      adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"}
                    />
                  </React.Suspense>
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* PILLAR 6: CLOUD & SYSTEM SETTINGS                              */}
            {/* ============================================================== */}
            {activePillar === "system" && isActivePillarAllowed && (
              <div className="space-y-4">
                {/* Segmented Tab Bar (Mobile & Desktop Friendly) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E]">
                  {[
                    { id: "features", label: "App", icon: Wrench, allowed: rbacPermissions.canViewAppSettings },
                    { id: "staff", label: "Staff", icon: ShieldCheck, allowed: rbacPermissions.canViewStaffSection },
                    { id: "crashes", label: "Crashes", icon: Terminal, allowed: rbacPermissions.canViewCrashes },
                    { id: "backups", label: "Backup", icon: Archive, allowed: rbacPermissions.canViewBackups },
                  ]
                    .filter((tab) => tab.allowed)
                    .map((tab) => {
                    const Icon = tab.icon;
                    const isActive = subTabSystem === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSubTabSystem(tab.id as any)}
                        className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2 px-1 rounded-xl text-[11px] sm:text-xs font-bold transition-ui cursor-pointer ${
                          isActive
                            ? "bg-[#7045D8] text-white shadow-xs"
                            : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#241D48]"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <React.Suspense fallback={<AdminSectionLoader type="cards" title="Loading System Tools..." />}>
                  {/* 1. App & Features */}
                  {subTabSystem === "features" && rbacPermissions.canViewAppSettings && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap gap-1.5 p-1.5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E]">
                        {[
                          { id: "config_center", label: "Config Center", allowed: true },
                          { id: "features", label: "Features", allowed: rbacPermissions.canEditAppSettings },
                          { id: "ads", label: "AdMob", allowed: rbacPermissions.canEditAppSettings },
                          { id: "pdf", label: "PDF", allowed: rbacPermissions.canEditAppSettings },
                          { id: "config", label: "Version", allowed: rbacPermissions.canEditAppSettings },
                        ]
                          .filter((item) => item.allowed)
                          .map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setFeatureOrConfig(item.id as any)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-ui cursor-pointer ${
                              featureOrConfig === item.id
                                ? "bg-[#7045D8] text-white shadow-xs"
                                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#241D48]"
                            }`}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>

                      {featureOrConfig === "config_center" && (
                        <AppConfigurationHub
                          userProfile={props.userProfile}
                          adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"}
                        />
                      )}
                      {featureOrConfig === "features" && rbacPermissions.canEditAppSettings && (
                        <AdminFeatureControlSection adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"} />
                      )}
                      {featureOrConfig === "ads" && rbacPermissions.canEditAppSettings && (
                        <AdminAdMobControlSection adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"} />
                      )}
                      {featureOrConfig === "pdf" && rbacPermissions.canEditAppSettings && (
                        <AdminPDFControlSection adminEmail={cloudAuthState.userEmail || props.userProfile?.email || "admin"} />
                      )}
                      {featureOrConfig === "config" && rbacPermissions.canEditAppSettings && (
                        <AppConfigMaintenanceSection />
                      )}
                    </div>
                  )}

                  {/* 3. Staff & Ranks */}
                  {subTabSystem === "staff" && rbacPermissions.canViewStaffSection && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-[#130E26] rounded-xl border border-slate-200/80 dark:border-[#31275E] max-w-xs">
                        <button
                          type="button"
                          onClick={() => setStaffOrLeaderboard("staff")}
                          className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-ui cursor-pointer ${
                            staffOrLeaderboard === "staff"
                              ? "bg-white dark:bg-[#1B1536] text-[#7045D8] dark:text-[#A78BFA] shadow-xs"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          Staff &amp; RBAC
                        </button>
                        <button
                          type="button"
                          onClick={() => setStaffOrLeaderboard("leaderboard")}
                          className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-ui cursor-pointer ${
                            staffOrLeaderboard === "leaderboard"
                              ? "bg-white dark:bg-[#1B1536] text-[#7045D8] dark:text-[#A78BFA] shadow-xs"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          Leaderboard
                        </button>
                      </div>

                      {staffOrLeaderboard === "staff" ? (
                        <StaffManagementSection currentUserProfile={props.userProfile} />
                      ) : (
                        <LeaderboardManagerSection />
                      )}
                    </div>
                  )}

                  {/* 3. Crashes */}
                  {subTabSystem === "crashes" && rbacPermissions.canViewCrashes && (
                    <div className="space-y-5">
                      <CrashReportsSection />
                    </div>
                  )}

                  {/* 5. Backups & Export */}
                  {subTabSystem === "backups" && rbacPermissions.canViewBackups && (
                    <div className="space-y-5">
                      <BackupRestoreSection userProfile={props.userProfile} />
                      <ExportDataWidget questionsStore={props.questionsStore} />
                    </div>
                  )}
                </React.Suspense>
              </div>
            )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* ===================================================================== */}
      {/* 4. MODALS & DIALOGS                                                   */}
      {/* ===================================================================== */}
      {showCoachingHierarchyModal && (
        <React.Suspense fallback={null}>
          <ManageCoachingHierarchyModal
            isOpen={showCoachingHierarchyModal}
            onClose={() => setShowCoachingHierarchyModal(false)}
          />
        </React.Suspense>
      )}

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
                saveUserQuestionsStore(initialStore);

                // Sync newTopic & questions to Supabase
                try {
                  const { saveTopicToSupabase, upsertQuestionsToSupabase } = await import("../utils/supabaseSyncService");
                  if (newTopic) {
                    await saveTopicToSupabase(newTopic);
                  }
                  const syncRes = await upsertQuestionsToSupabase(pendingQuestions);
                  if (syncRes.success && syncRes.cloudSynced) {
                    const syncedIds = new Set(pendingQuestions.map((q: any) => q.id));
                    const cacheMap = new Map<string, any>();
                    currentCache.forEach((q: any) => q?.id && cacheMap.set(q.id, q));
                    pendingQuestions.forEach((q: any) => q?.id && cacheMap.set(q.id, { ...q, syncStatus: "synced" }));
                    const syncedStore: UserQuestionsStore = {
                      ...initialStore,
                      customQuestions: (initialStore.customQuestions || []).filter((q: any) => !syncedIds.has(q.id)),
                      cloudCacheQuestions: Array.from(cacheMap.values()),
                    };
                    props.onStoreUpdated(syncedStore);
                    saveUserQuestionsStore(syncedStore);
                    triggerAdminToast(
                      "success",
                      "Excel Import Complete",
                      `${syncRes.count} questions imported and synced to Supabase!`
                    );
                  } else {
                    triggerAdminToast(
                      "info",
                      "Saved Locally (Cloud Sync Pending)",
                      syncRes.cloudErrorMessage || syncRes.message || `${pendingQuestions.length} questions saved locally. Run Cloud Sync to upload.`
                    );
                  }
                } catch (syncErr: any) {
                  triggerAdminToast(
                    "info",
                    "Saved Locally (Cloud Sync Pending)",
                    syncErr?.message || `${pendingQuestions.length} questions saved locally. Run Cloud Sync to upload.`
                  );
                }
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
          <SyncProgressModal progress={syncProgress} onClose={() => setSyncProgress(null)} />
        </React.Suspense>
      )}

      {showConfirm && (
        <React.Suspense fallback={null}>
          <SyncConfirmationModal itemCount={getSyncCost()} onConfirm={handleSyncClick} onClose={() => setShowConfirm(false)} />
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
        <div className="pointer-events-auto mx-auto max-w-md rounded-[20px] border border-slate-200/90 dark:border-[#31275E] bg-white/96 dark:bg-[#15102B]/96 backdrop-blur-md shadow-[0_8px_24px_rgba(15,23,42,0.08)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.28)]">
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
                  className={`group relative flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl px-1 transition-ui duration-150 cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] ${
                    isActive
                      ? "bg-[#7045D8]/10 dark:bg-[#7045D8]/16 text-[#7045D8] dark:text-[#C4B5FD]"
                      : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#1B1536] hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <span
                    className={`absolute top-1.5 h-1 w-1 rounded-full transition-opacity ${
                      isActive ? "opacity-100 bg-[#7045D8] dark:bg-[#A78BFA]" : "opacity-0"
                    }`}
                    aria-hidden="true"
                  />
                  <Icon className="w-[20px] h-[20px]" strokeWidth={isActive ? 2 : 1.7} />
                  <span className={`text-[10px] leading-none tracking-tight truncate max-w-full ${isActive ? "font-semibold" : "font-medium"}`}>
                    {pillar.shortTitle}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Open full admin menu"
              aria-expanded={isSidebarOpen}
              className={`relative flex min-h-[56px] flex-col items-center justify-center gap-1.5 rounded-xl px-1 transition-ui duration-150 cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] ${
                isSidebarOpen || ["ai", "system", "revenue"].includes(activePillar)
                  ? "bg-[#7045D8]/10 dark:bg-[#7045D8]/16 text-[#7045D8] dark:text-[#C4B5FD]"
                  : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#1B1536] hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <span
                className={`absolute top-1.5 h-1 w-1 rounded-full transition-opacity ${
                  isSidebarOpen || ["ai", "system", "revenue"].includes(activePillar)
                    ? "opacity-100 bg-[#7045D8] dark:bg-[#A78BFA]"
                    : "opacity-0"
                }`}
                aria-hidden="true"
              />
              <span className="relative flex h-5 w-5 flex-col items-start justify-center gap-[3px]" aria-hidden="true">
                <span className="h-[1.75px] w-[16px] rounded-full bg-current" />
                <span className="h-[1.75px] w-[11px] rounded-full bg-current/75" />
                <span className="h-[1.75px] w-[14px] rounded-full bg-current/55" />
              </span>
              <span className={`text-[10px] leading-none tracking-tight ${isSidebarOpen ? "font-semibold" : "font-medium"}`}>Menu</span>
            </button>
          </div>
        </div>
      </nav>
    </div>
  );
};

export default AdminTab;
