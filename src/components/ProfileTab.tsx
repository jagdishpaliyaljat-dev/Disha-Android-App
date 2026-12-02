import React, { useMemo, useState, useEffect, useRef } from "react";
import { clearIndexedDB } from "../utils/indexedDbCache";
import { safeClearLocalStorage, safeClearSessionStorage } from "../utils/safeStorage";
import {
  ProgressStore,
  AppSettings,
  Question,
  ActiveTab,
  UserProfile,
} from "../types";
import { loadUserProfile, DEFAULT_USER_PROFILE, saveUserProfile, isUserAdmin } from "../utils/userProfileStorage";
import { triggerHaptic } from "../utils/audioFeedback";
import {
  User,
  Settings,
  RotateCcw,
  Info,
  ChevronRight,
  Mail,
  Send,
  Check,
  X,
  Edit2,
  AlertCircle,
  LogOut,
  Trash2,
  Star,
  LogIn,
  Share2,
  RefreshCw,
  Shield,
  Sparkles,
  Sun,
  Moon,
  Target,
  CheckCircle2,
  Award,
  Zap,
  Crown,
  ArrowLeft,
  Eye,
  FileText,
  ChevronDown,
  ShieldCheck,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import ShareModal, { ShareData } from "./ShareModal";
import { AppSettingsModal } from "./AppSettingsModal";
import { PlayStoreReviewPromptModal } from "./PlayStoreReviewPromptModal";
import { AppLogo } from "./AppLogo";
import { UserAvatar } from "./ui/UserAvatar";
import { isVipProgramEnabled } from "../services/payment/premiumConfigService";

interface ProfileTabProps {
  user?: UserProfile | null;
  isAuthenticated?: boolean;
  onOpenLogin?: () => void;
  progressStore: ProgressStore;
  settings: AppSettings;
  questions?: Question[];
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  onUpdateProfile?: (profile: UserProfile) => void;
  onResetProgress: () => void;
  onNavigateTab?: (tab: ActiveTab) => void;
  onLogout?: () => void;
  onOpenPremium?: () => void;
}

const POPULAR_TARGET_EXAMS = [
  "RPSC RAS (Prelims & Mains)",
  "RPSC Sub Inspector (SI)",
  "RSMSSB CET (Graduate / 12th)",
  "REET (Level 1 & 2)",
  "Rajasthan Patwar",
  "RPSC 1st & 2nd Grade Teacher",
  "RPSC Assistant Professor",
  "Rajasthan Police Constable",
];

export const ProfileTab: React.FC<ProfileTabProps> = ({
  user,
  isAuthenticated = false,
  onOpenLogin,
  progressStore = {},
  settings,
  questions = [],
  onUpdateSettings,
  onUpdateProfile = () => {},
  onResetProgress,
  onNavigateTab,
  onLogout,
  onOpenPremium,
}) => {
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState("");
  const [showCacheResetConfirm, setShowCacheResetConfirm] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [shareData, setShareData] = useState<ShareData | null>(null);
  const [isLegalExpanded, setIsLegalExpanded] = useState(false);
  const [isDataControlsExpanded, setIsDataControlsExpanded] = useState(false);

  const [activeProfile, setActiveProfile] = useState<UserProfile>(user || DEFAULT_USER_PROFILE);

  useEffect(() => {
    if (user) {
      setActiveProfile(user);
    } else {
      const local = loadUserProfile();
      if (local) setActiveProfile(local);
    }
  }, [user]);

  const [editName, setEditName] = useState("");
  const [editTargetExam, setEditTargetExam] = useState("");
  const [editDailyGoal, setEditDailyGoal] = useState<number>(30);

  useEffect(() => {
    if (activeProfile) {
      setEditName(activeProfile.name || "");
      setEditTargetExam(activeProfile.targetExam || "RPSC RAS Pre");
      setEditDailyGoal(activeProfile.dailyGoalQuestions || settings.dailyGoal || 30);
    }
  }, [activeProfile, settings.dailyGoal]);

  const userName = !isAuthenticated
    ? "Guest Aspirant"
    : (activeProfile?.name && activeProfile.name !== "Student" && activeProfile.name !== "Guest Aspirant"
        ? activeProfile.name
        : (activeProfile?.email?.split("@")[0] || "Aspirant"));
  const isAdmin = isUserAdmin(activeProfile);

  // Master VIP switch is admin-controlled; refresh when the config changes.
  const [vipEnabled, setVipEnabled] = useState<boolean>(() => isVipProgramEnabled());
  useEffect(() => {
    const sync = () => setVipEnabled(isVipProgramEnabled());
    sync();
    window.addEventListener("disha_monetization_updated", sync);
    window.addEventListener("disha_premium_config_updated", sync);
    return () => {
      window.removeEventListener("disha_monetization_updated", sync);
      window.removeEventListener("disha_premium_config_updated", sync);
    };
  }, []);

  const isVipActive = Boolean(
    activeProfile?.isPremium &&
      (!activeProfile?.premiumUntil || new Date(activeProfile.premiumUntil).getTime() > Date.now())
  );
  const vipValidTill = activeProfile?.premiumUntil
    ? new Date(activeProfile.premiumUntil).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  // Computed Metrics
  const progressValues = useMemo(() => Object.values(progressStore), [progressStore]);

  const attemptedCount = useMemo(() => {
    if (questions.length > 0) {
      return questions.filter((q) => progressStore[q.id] && progressStore[q.id].status !== "unattempted").length;
    }
    return progressValues.filter((p) => p.status !== "unattempted").length;
  }, [questions, progressStore, progressValues]);

  const accuracyPercent = useMemo(() => {
    const attemptedEntries = progressValues.filter((p) => p.status !== "unattempted");
    if (attemptedEntries.length === 0) return 0;
    const correctEntries = attemptedEntries.filter((p) => p.status === "correct").length;
    return Math.round((correctEntries / attemptedEntries.length) * 100);
  }, [progressValues]);

  const dailyGoal = activeProfile?.dailyGoalQuestions || settings.dailyGoal || 30;

  // Level & XP System
  const currentLevel = Math.max(1, Math.floor(attemptedCount / 25) + 1);
  const questionsInCurrentLevel = attemptedCount % 25;
  const remainingForNextLevel = 25 - questionsInCurrentLevel;
  const levelProgressPercent = Math.min(100, Math.round((questionsInCurrentLevel / 25) * 100));

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 2600);
  };

  const handleShareInvite = () => {
    triggerHaptic("light");
    setShareData({
      title: "Disha PYQ — Exam Preparation Platform",
      text: `Hello! I am preparing for ${activeProfile.targetExam || "Rajasthan Competitive Exams"} on Disha PYQ with authentic previous year questions and live mock tests. Join me:`,
      url: typeof window !== "undefined" ? window.location.origin : "https://dishapyq.online",
      category: "Study Group Invite",
    });
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: UserProfile = {
      ...activeProfile,
      name: editName.trim() || "Aspirant",
      targetExam: editTargetExam.trim() || "RPSC RAS Pre",
      dailyGoalQuestions: Number(editDailyGoal) || 30,
    };
    setActiveProfile(updated);
    saveUserProfile(updated);
    onUpdateProfile?.(updated);
    onUpdateSettings({ dailyGoal: Number(editDailyGoal) || 30 });
    setShowEditProfileModal(false);
    showToast("Profile updated successfully!");
  };

  return (
    <div
      className="flex flex-col h-full bg-[#F8FAFC] dark:bg-[#130E26] overflow-y-auto pb-28 md:pb-10 selection:bg-[#7045D8] selection:text-white"
      id="profile-tab"
    >
      {/* ─────────────────────────────────────────────────────────────
          1. MINIMAL STICKY APP BAR (40px+ Touch Targets)
      ───────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 md:top-14 z-30 bg-white/95 dark:bg-[#130E26]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#31275E] select-none w-full max-w-full overflow-hidden transition-colors pt-[env(safe-area-inset-top,0px)] md:pt-0">
        <div className="min-h-[60px] px-4 sm:px-6 py-2 max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                if (typeof onNavigateTab === "function") {
                  onNavigateTab("home");
                } else if (typeof window !== "undefined" && window.history.length > 1) {
                  window.history.back();
                }
              }}
              className="md:hidden w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#1B1536] hover:bg-slate-200 dark:hover:bg-[#241D48] border border-slate-200 dark:border-[#31275E] flex items-center justify-center text-slate-700 dark:text-slate-200 active:scale-95 transition-all cursor-pointer shrink-0"
              aria-label="Back to Home"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-slate-50 leading-tight truncate">
                Profile
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Eye Comfort Toggle */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onUpdateSettings({ eyeComfort: !settings.eyeComfort });
              }}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0 ${
                settings.eyeComfort
                  ? "bg-amber-500/15 border-amber-500 text-amber-600 dark:text-amber-400"
                  : "bg-slate-100 dark:bg-[#1B1536] hover:bg-slate-200 dark:hover:bg-[#241D48] border-slate-200 dark:border-[#31275E] text-slate-600 dark:text-slate-300"
              }`}
              aria-label={settings.eyeComfort ? "Disable Eye Comfort" : "Enable Eye Comfort"}
              title={settings.eyeComfort ? "Eye Comfort On" : "Eye Comfort Off"}
            >
              <Eye className="w-4 h-4" />
            </button>

            {/* Dark / Light / AMOLED Theme Toggle */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                if (!settings.darkMode) {
                  onUpdateSettings({ darkMode: true, amoledBlack: false });
                } else if (!settings.amoledBlack) {
                  onUpdateSettings({ darkMode: true, amoledBlack: true });
                } else {
                  onUpdateSettings({ darkMode: false, amoledBlack: false });
                }
              }}
              className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#1B1536] hover:bg-slate-200 dark:hover:bg-[#241D48] border border-slate-200 dark:border-[#31275E] flex items-center justify-center text-slate-700 dark:text-slate-200 active:scale-95 transition-all cursor-pointer shrink-0"
              aria-label="Switch Theme (Light / Dark / AMOLED)"
              title="Switch Theme"
            >
              {!settings.darkMode ? (
                <Moon className="w-4 h-4 text-[#7045D8]" />
              ) : settings.amoledBlack ? (
                <Sparkles className="w-4 h-4 text-amber-400" />
              ) : (
                <Sun className="w-4 h-4 text-amber-400" />
              )}
            </button>

            {/* App & Practice Settings */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setShowSettingsModal(true);
              }}
              className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#1B1536] hover:bg-slate-200 dark:hover:bg-[#241D48] border border-slate-200 dark:border-[#31275E] flex items-center justify-center text-slate-700 dark:text-slate-200 active:scale-95 transition-all cursor-pointer shrink-0"
              aria-label="App & Practice Settings"
              title="Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* ─────────────────────────────────────────────────────────────
          2. MAIN CONTENT CONTAINER (PRIORITIZED ARCHITECTURE)
      ───────────────────────────────────────────────────────────── */}
      <main className="px-4 sm:px-6 pt-4 space-y-5 max-w-2xl mx-auto w-full">
        {/* 1. HERO ASPIRANT IDENTITY & STATS CARD */}
        <section
          aria-label="Aspirant Profile Summary"
          className="bg-white dark:bg-[#1B1536] p-4 rounded-2xl border border-slate-200 dark:border-[#31275E] shadow-xs relative overflow-hidden"
        >
          <div className="flex items-start gap-3.5">
            {/* Circular Avatar with Premium Gold Ring for VIP */}
            <div className="relative shrink-0">
              <div
                className={`w-14 h-14 rounded-full transition-all ${
                  isVipActive
                    ? "p-[2.5px] bg-gradient-to-tr from-amber-400 via-yellow-300 to-amber-500 ring-2 ring-amber-400/40 shadow-md shadow-amber-500/20"
                    : "p-0.5 bg-gradient-to-tr from-[#7045D8] via-[#5B32BF] to-[#A78BFA] shadow-xs"
                }`}
              >
                <div className="w-full h-full rounded-full overflow-hidden bg-slate-100 dark:bg-[#130E26] flex items-center justify-center">
                  <UserAvatar
                    name={userName}
                    photoURL={activeProfile?.photoURL}
                    sizeClassName="w-full h-full"
                  />
                </div>
              </div>
              {isVipActive && (
                <span
                  title="VIP Member"
                  className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-400 text-white flex items-center justify-center shadow-xs border-2 border-white dark:border-[#1B1536]"
                >
                  <Crown size={10} />
                </span>
              )}
            </div>

            {/* Profile Info */}
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <h2 className="text-base font-black text-slate-900 dark:text-slate-50 tracking-tight truncate leading-tight">
                    {userName}
                  </h2>
                  {isAdmin ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] text-[10px] font-black uppercase tracking-wider border border-[#7045D8]/20">
                      <Crown size={9} className="text-amber-500" />
                      Admin
                    </span>
                  ) : !isAuthenticated ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[10px] font-black uppercase tracking-wider border border-amber-500/20">
                      Guest
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] text-[10px] font-black uppercase tracking-wider border border-[#7045D8]/20">
                      Aspirant
                    </span>
                  )}
                </div>

                {isAuthenticated && (
                  <button
                    type="button"
                    aria-label="Edit Profile"
                    onClick={() => {
                      triggerHaptic("light");
                      setShowEditProfileModal(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#241D48] hover:bg-[#7045D8]/10 text-slate-700 dark:text-slate-200 hover:text-[#7045D8] text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  >
                    <Edit2 size={11} />
                    <span>Edit</span>
                  </button>
                )}
              </div>

              {activeProfile?.email && (
                <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  <Mail size={11} className="shrink-0" />
                  <span className="truncate">{activeProfile.email}</span>
                  <CheckCircle2 size={11} className="text-emerald-500 shrink-0" />
                </div>
              )}

              {/* Target Exam Chip */}
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#130E26] border border-slate-200/80 dark:border-[#31275E] text-[11px] font-semibold text-[#7045D8] dark:text-[#A78BFA] max-w-full">
                <Target size={12} className="text-[#7045D8] shrink-0" />
                <span className="truncate">{activeProfile?.targetExam || "RPSC RAS Pre"}</span>
              </div>
            </div>
          </div>

          {/* 3-Pill Study Stats Summary Strip */}
          <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-[#31275E]/60 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200/60 dark:border-[#31275E]/70 px-2.5 py-2 text-center">
              <div className="text-sm font-black text-slate-900 dark:text-slate-50 tabular-nums">
                {attemptedCount}
              </div>
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                Solved
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200/60 dark:border-[#31275E]/70 px-2.5 py-2 text-center">
              <div className="text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                {accuracyPercent}%
              </div>
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                Accuracy
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200/60 dark:border-[#31275E]/70 px-2.5 py-2 text-center">
              <div className="text-sm font-black text-[#7045D8] dark:text-[#A78BFA] tabular-nums">
                {dailyGoal} Qs
              </div>
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                Daily Goal
              </div>
            </div>
          </div>

          {/* Level & XP Progress Bar */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-[#31275E]/60">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              <span className="flex items-center gap-1.5">
                <Zap size={13} className="text-amber-500" />
                Level {currentLevel} Aspirant
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {remainingForNextLevel} Qs to next level
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-[#130E26] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#7045D8] to-[#A78BFA] transition-all duration-500"
                style={{ width: `${levelProgressPercent}%` }}
              />
            </div>
          </div>

          {/* Guest Mode Sign-In Banner */}
          {!isAuthenticated && (
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-[#31275E]/60 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                Sign in to sync your progress, bookmarks, and live rank.
              </p>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("medium");
                  onOpenLogin?.();
                }}
                className="px-3.5 py-2 min-h-[40px] bg-[#7045D8] hover:bg-[#5B32BF] text-white rounded-xl text-xs font-bold shadow-xs active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <LogIn size={14} />
                <span>Sign In</span>
              </button>
            </div>
          )}
        </section>

        {/* 2. VIP PASS MEMBERSHIP CARD (Visible for BOTH Logged-in & Guest when enabled) */}
        {vipEnabled && (
          <section
            aria-label="VIP Pass Status"
            className={`relative overflow-hidden p-4 rounded-2xl border shadow-xs flex items-center justify-between gap-3 ${
              isVipActive
                ? "bg-gradient-to-r from-emerald-700 to-teal-700 border-emerald-400/40 text-white"
                : "bg-gradient-to-r from-[#4C1D95] via-[#6D28D9] to-[#7045D8] border-[#A78BFA]/40 text-white"
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Crown size={19} className="text-amber-300" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black tracking-tight text-white flex items-center gap-1.5">
                  {isVipActive ? "VIP Pass Active" : "Unlock Disha VIP Pass"}
                  {isVipActive && <CheckCircle2 size={14} className="text-emerald-200 shrink-0" />}
                </h3>
                <p className="text-[11px] font-medium text-white/90 truncate mt-0.5">
                  {isVipActive
                    ? vipValidTill
                      ? `Valid until: ${vipValidTill}`
                      : "All premium features & ad-free experience active"
                    : "Unlimited PYQs, AI Tutor & 100% ad-free"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("medium");
                onOpenPremium?.();
              }}
              className="px-3.5 py-2 min-h-[40px] bg-white text-[#4C1D95] hover:bg-slate-100 rounded-xl text-xs font-black active:scale-95 transition-all shrink-0 cursor-pointer shadow-xs flex items-center gap-1"
            >
              <span>{isVipActive ? "Details" : "Upgrade"}</span>
              <ChevronRight size={14} />
            </button>
          </section>
        )}

        {/* 3. ADMIN PORTAL QUICK ACCESS (IF ADMIN) */}
        {isAdmin && (
          <section className="bg-gradient-to-r from-[#1E1B4B] to-[#312E81] text-white p-4 rounded-2xl border border-indigo-400/30 shadow-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                <Shield size={18} className="text-amber-400" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black tracking-tight text-white">Administrator Portal</h3>
                <p className="text-[11px] text-indigo-200 truncate">
                  Dashboard, PYQ management & monetization controls
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("medium");
                onNavigateTab?.("admin");
              }}
              className="px-3.5 py-2 min-h-[40px] bg-white text-[#1E1B4B] hover:bg-slate-100 rounded-xl text-xs font-black active:scale-95 transition-all shrink-0 cursor-pointer shadow-xs flex items-center gap-1"
            >
              <span>Admin Panel</span>
              <ChevronRight size={14} />
            </button>
          </section>
        )}

        {/* ─────────────────────────────────────────────────────────────
            4. GROUP 1: COMMUNITY & FEEDBACK
        ───────────────────────────────────────────────────────────── */}
        <section className="space-y-1.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
            Community & Sharing
          </h3>
          <div className="bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E] shadow-xs overflow-hidden divide-y divide-slate-100 dark:divide-[#31275E]/60">
            {/* Rate on Google Play */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setShowReviewModal(true);
              }}
              className="w-full min-h-[54px] flex items-center justify-between p-3.5 hover:bg-amber-50/40 dark:hover:bg-amber-950/20 transition-colors cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                  <Star size={18} className="fill-amber-500" />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                    Rate the App
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    Leave a 5-star review on Google Play
                  </span>
                </div>
              </div>
              <ChevronRight size={16} className="text-amber-400 group-hover:text-amber-500 transition-colors shrink-0" />
            </button>

            {/* Share App */}
            <button
              type="button"
              onClick={handleShareInvite}
              className="w-full min-h-[54px] flex items-center justify-between p-3.5 hover:bg-slate-50 dark:hover:bg-[#241D48]/50 transition-colors cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                  <Share2 size={18} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                    Share with Friends
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    Invite fellow Rajasthan exam aspirants
                  </span>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-400 group-hover:text-[#7045D8] transition-colors shrink-0" />
            </button>

            {/* Telegram Channel */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                window.open("https://t.me/disha2020_official", "_blank", "noopener,noreferrer");
              }}
              className="w-full min-h-[54px] flex items-center justify-between p-3.5 hover:bg-slate-50 dark:hover:bg-[#241D48]/50 transition-colors cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-500 flex items-center justify-center shrink-0">
                  <Send size={18} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                    Join Telegram Channel
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    Daily PYQ updates and exam notifications
                  </span>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-400 group-hover:text-[#7045D8] transition-colors shrink-0" />
            </button>
          </div>
        </section>

        {/* ─────────────────────────────────────────────────────────────
            5. GROUP 2: LEGAL & TRANSPARENCY (With Section Header)
        ───────────────────────────────────────────────────────────── */}
        <section className="space-y-1.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
            Legal & Support
          </h3>
          <div className="bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E] shadow-xs overflow-hidden transition-all duration-200">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setIsLegalExpanded((prev) => !prev);
              }}
              aria-expanded={isLegalExpanded}
              className="w-full min-h-[54px] flex items-center justify-between p-3.5 hover:bg-slate-50 dark:hover:bg-[#241D48]/50 transition-colors cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <ShieldCheck size={18} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                    Policies, Privacy &amp; Support
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    Privacy Policy, Terms, Disclaimer &amp; Contact
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 text-slate-400 group-hover:text-[#7045D8] transition-colors ml-2">
                <ChevronDown
                  size={18}
                  className={`transition-transform duration-200 ${
                    isLegalExpanded ? "rotate-180 text-[#7045D8]" : ""
                  }`}
                />
              </div>
            </button>

            <AnimatePresence>
              {isLegalExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: "easeInOut" }}
                  className="overflow-hidden border-t border-slate-100 dark:border-[#31275E]/60 bg-slate-50/50 dark:bg-[#150F2E]/60 divide-y divide-slate-100 dark:divide-[#31275E]/40"
                >
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setShowAboutModal(true);
                    }}
                    className="w-full min-h-[48px] flex items-center justify-between p-3 pl-5 hover:bg-white dark:hover:bg-[#241D48]/80 transition-colors cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                        <Info size={15} />
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                        About Us
                      </span>
                    </div>
                    <ChevronRight size={15} className="text-slate-400 group-hover:text-[#7045D8] transition-colors shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      onNavigateTab?.("privacy-policy");
                    }}
                    className="w-full min-h-[48px] flex items-center justify-between p-3 pl-5 hover:bg-white dark:hover:bg-[#241D48]/80 transition-colors cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Shield size={15} />
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                        Privacy Policy
                      </span>
                    </div>
                    <ChevronRight size={15} className="text-slate-400 group-hover:text-emerald-500 transition-colors shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      onNavigateTab?.("terms-of-service");
                    }}
                    className="w-full min-h-[48px] flex items-center justify-between p-3 pl-5 hover:bg-white dark:hover:bg-[#241D48]/80 transition-colors cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-[#241D48] text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
                        <FileText size={15} />
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                        Terms of Service
                      </span>
                    </div>
                    <ChevronRight size={15} className="text-slate-400 group-hover:text-slate-600 transition-colors shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      onNavigateTab?.("disclaimer");
                    }}
                    className="w-full min-h-[48px] flex items-center justify-between p-3 pl-5 hover:bg-white dark:hover:bg-[#241D48]/80 transition-colors cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <AlertCircle size={15} />
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                        Government Disclaimer
                      </span>
                    </div>
                    <ChevronRight size={15} className="text-slate-400 group-hover:text-amber-500 transition-colors shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      onNavigateTab?.("contact");
                    }}
                    className="w-full min-h-[48px] flex items-center justify-between p-3 pl-5 hover:bg-white dark:hover:bg-[#241D48]/80 transition-colors cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                        <Mail size={15} />
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                        Contact &amp; Support
                      </span>
                    </div>
                    <ChevronRight size={15} className="text-slate-400 group-hover:text-[#7045D8] transition-colors shrink-0" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* ─────────────────────────────────────────────────────────────
            6. GROUP 3: ACCOUNT & DATA (Safe Controls Separated from Danger Zone)
        ───────────────────────────────────────────────────────────── */}
        <section className="space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
            Account &amp; Data
          </h3>

          {/* Safe Account Actions */}
          <div className="bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E] shadow-xs overflow-hidden divide-y divide-slate-100 dark:divide-[#31275E]/60">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setShowCacheResetConfirm(true);
              }}
              className="w-full min-h-[54px] flex items-center justify-between p-3.5 hover:bg-slate-50 dark:hover:bg-[#241D48]/50 transition-colors cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#241D48] text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
                  <RefreshCw size={18} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                    Clear Offline Cache
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    Refresh latest questions and data from server
                  </span>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-400 group-hover:text-[#7045D8] transition-colors shrink-0" />
            </button>

            {isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  onLogout?.();
                }}
                className="w-full min-h-[54px] flex items-center justify-between p-3.5 hover:bg-slate-50 dark:hover:bg-[#241D48]/50 transition-colors cursor-pointer text-left group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                    <LogOut size={18} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                      Sign Out
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                      Your cloud data will remain safely synced
                    </span>
                  </div>
                </div>
                <ChevronRight size={16} className="text-slate-400 group-hover:text-[#7045D8] transition-colors shrink-0" />
              </button>
            )}
          </div>

          {/* Collapsible Danger Zone */}
          <div className="bg-white dark:bg-[#1B1536] rounded-2xl border border-rose-200/80 dark:border-rose-900/40 shadow-xs overflow-hidden transition-all duration-200">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setIsDataControlsExpanded((prev) => !prev);
              }}
              aria-expanded={isDataControlsExpanded}
              className="w-full min-h-[52px] flex items-center justify-between p-3.5 hover:bg-rose-50/40 dark:hover:bg-rose-950/20 transition-colors cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertCircle size={18} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-rose-700 dark:text-rose-400 block truncate">
                    Data Reset &amp; Account Deletion (Danger Zone)
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    Caution: These actions are permanent and irreversible
                  </span>
                </div>
              </div>
              <ChevronDown
                size={18}
                className={`text-rose-400 transition-transform duration-200 shrink-0 ${
                  isDataControlsExpanded ? "rotate-180 text-rose-600" : ""
                }`}
              />
            </button>

            <AnimatePresence>
              {isDataControlsExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: "easeInOut" }}
                  className="overflow-hidden border-t border-rose-100 dark:border-rose-900/40 bg-rose-50/20 dark:bg-[#150F2E]/60 divide-y divide-rose-100 dark:divide-rose-900/30"
                >
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setShowResetConfirm(true);
                    }}
                    className="w-full min-h-[50px] flex items-center justify-between p-3 pl-5 hover:bg-rose-50/60 dark:hover:bg-rose-950/30 transition-colors cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                        <RotateCcw size={15} />
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-400 truncate">
                        Reset Progress
                      </span>
                    </div>
                    <ChevronRight size={15} className="text-rose-400/80 shrink-0" />
                  </button>

                  {isAuthenticated && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("medium");
                        setShowDeleteAccountModal(true);
                        setDeleteConfirmText("");
                      }}
                      className="w-full min-h-[50px] flex items-center justify-between p-3 pl-5 hover:bg-rose-50/60 dark:hover:bg-rose-950/30 transition-colors cursor-pointer text-left group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                          <Trash2 size={15} />
                        </div>
                        <span className="text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-400 truncate">
                          Permanently Delete Account
                        </span>
                      </div>
                      <ChevronRight size={15} className="text-rose-400 shrink-0" />
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* Minimal Footer */}
        <div className="text-center pt-2 pb-6 space-y-1 select-none">
          <p className="text-[11px] font-bold text-[#7045D8] dark:text-[#A78BFA] tracking-wide">
            Disha PYQ • Rajasthan Exam Specialist
          </p>
          <p className="text-[10px] text-slate-400 dark:text-slate-500">
            RPSC • RSMSSB • REET • CET • Patwar • SI
          </p>
        </div>
      </main>

      {/* ─────────────────────────────────────────────────────────────
          4. POPUPS & ACTION MODALS
      ───────────────────────────────────────────────────────────── */}

      {/* Edit Profile Modal */}
      {showEditProfileModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setShowEditProfileModal(false)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            role="dialog"
            aria-modal="true"
            aria-label="Edit Profile"
            className="relative bg-white dark:bg-[#1B1536] rounded-2xl p-5 w-full max-w-sm border border-slate-200 dark:border-[#31275E] shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-[#31275E]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#7045D8]/10 text-[#7045D8] flex items-center justify-center">
                  <User size={16} />
                </div>
                <h3 className="text-sm font-black text-slate-900 dark:text-slate-50">
                  Edit Aspirant Profile
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowEditProfileModal(false)}
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#241D48] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Your Name"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-xs font-medium text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-[#7045D8]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Target Exam
                </label>
                <input
                  type="text"
                  value={editTargetExam}
                  onChange={(e) => setEditTargetExam(e.target.value)}
                  placeholder="e.g. RPSC RAS Pre"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-xs font-medium text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-[#7045D8]"
                />

                <div className="flex flex-wrap gap-1.5 mt-2">
                  {POPULAR_TARGET_EXAMS.slice(0, 4).map((exam) => (
                    <button
                      key={exam}
                      type="button"
                      onClick={() => setEditTargetExam(exam)}
                      className={`text-[10px] font-semibold px-2 py-1 rounded-lg border transition-all cursor-pointer ${
                        editTargetExam === exam
                          ? "bg-[#7045D8] text-white border-[#7045D8]"
                          : "bg-slate-50 dark:bg-[#130E26] border-slate-200 dark:border-[#31275E] text-slate-600 dark:text-slate-300 hover:border-[#7045D8]"
                      }`}
                    >
                      {exam.split(" ")[1] || exam}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Daily Question Goal ({editDailyGoal} Qs)
                </label>
                <input
                  type="range"
                  min="10"
                  max="100"
                  step="5"
                  value={editDailyGoal}
                  onChange={(e) => setEditDailyGoal(Number(e.target.value))}
                  className="w-full accent-[#7045D8]"
                />
                <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                  <span>10 Qs</span>
                  <span>50 Qs</span>
                  <span>100 Qs</span>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditProfileModal(false)}
                  className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#241D48] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-[#7045D8] hover:bg-[#5B32BF] text-white text-xs font-bold shadow-xs active:scale-95 transition-all"
                >
                  Save Profile
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Reset Progress Confirmation Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setShowResetConfirm(false)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative bg-white dark:bg-[#1B1536] rounded-2xl p-5 w-full max-w-sm border border-rose-200 dark:border-rose-900/40 shadow-2xl space-y-3.5 text-center"
          >
            <div className="w-12 h-12 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle size={24} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-slate-50">
                Reset Study Progress?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                This will reset your question attempts, streaks, and analytics. This cannot be undone.
              </p>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                Type <span className="text-rose-600 font-bold">RESET</span> to confirm:
              </label>
              <input
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value.toUpperCase())}
                placeholder="RESET"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-rose-300 dark:border-rose-800 text-center text-xs font-black text-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowResetConfirm(false);
                  setResetConfirmText("");
                }}
                className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#241D48] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetConfirmText !== "RESET"}
                onClick={() => {
                  if (resetConfirmText === "RESET") {
                    onResetProgress();
                    setShowResetConfirm(false);
                    setResetConfirmText("");
                    showToast("Study progress reset successfully");
                  }
                }}
                className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs active:scale-95 transition-all"
              >
                Confirm Reset
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Clear Cache Modal */}
      {showCacheResetConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setShowCacheResetConfirm(false)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative bg-white dark:bg-[#1B1536] rounded-2xl p-5 w-full max-w-sm border border-slate-200 dark:border-[#31275E] shadow-2xl space-y-3.5 text-center"
          >
            <div className="w-12 h-12 rounded-xl bg-[#7045D8]/10 text-[#7045D8] flex items-center justify-center mx-auto">
              <RefreshCw size={24} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-slate-50">
                Clear Offline Cache?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Local cached questions will be refreshed from the server.
              </p>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCacheResetConfirm(false)}
                className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#241D48] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  triggerHaptic("light");
                  safeClearLocalStorage();
                  safeClearSessionStorage();
                  await clearIndexedDB().catch(() => {});
                  setShowCacheResetConfirm(false);
                  showToast("Cache purged. Refreshing...");
                  setTimeout(() => window.location.reload(), 1000);
                }}
                className="flex-1 py-2 rounded-xl bg-[#7045D8] hover:bg-[#5B32BF] text-white text-xs font-bold shadow-xs active:scale-95 transition-all"
              >
                Purge &amp; Refresh
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* About Modal */}
      {showAboutModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setShowAboutModal(false)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            role="dialog"
            aria-modal="true"
            aria-label="About Disha PYQ"
            className="relative bg-white dark:bg-[#1B1536] rounded-2xl p-5 w-full max-w-sm border border-slate-200 dark:border-[#31275E] shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#31275E]">
              <AppLogo size="sm" variant="horizontal" showTagline={true} />
              <button
                type="button"
                onClick={() => setShowAboutModal(false)}
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#241D48] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>
                <strong>Disha PYQ</strong> is a high-yield previous year question practice platform designed for Rajasthan competitive exams.
              </p>

              {/* Mandatory Non-Government Disclaimer */}
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                ⚠️ <strong>Disclaimer:</strong> Disha PYQ is an independent educational app and is not affiliated with or endorsed by RPSC, RSMSSB, or any Rajasthan government agency.
              </div>

              <div className="space-y-1.5 pt-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                <div className="flex items-center gap-2">
                  <Check size={13} className="text-emerald-500 shrink-0" />
                  <span>RPSC 5th Option (Option E) Standard Compliance</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check size={13} className="text-emerald-500 shrink-0" />
                  <span>25+ Years Verified Question Bank &amp; Explanations</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check size={13} className="text-emerald-500 shrink-0" />
                  <span>AI Weakness Analysis &amp; Topic Radar</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAboutModal(false)}
              className="w-full py-2 bg-[#7045D8] hover:bg-[#5B32BF] text-white rounded-xl text-xs font-bold active:scale-95 transition-all"
            >
              Close
            </button>
          </motion.div>
        </div>
      )}

      {/* Delete Account Modal (Google Play Policy Mandate) */}
      <AnimatePresence>
        {showDeleteAccountModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              onClick={() => setShowDeleteAccountModal(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-sm bg-white dark:bg-[#1B1536] rounded-2xl p-5 shadow-2xl border border-rose-200 dark:border-rose-900/40 z-10 space-y-3.5"
            >
              <div className="w-12 h-12 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center mx-auto">
                <Trash2 size={24} />
              </div>

              <div className="text-center">
                <h3 className="text-base font-black text-slate-900 dark:text-slate-50">
                  Delete Account &amp; Data?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  This action is permanent and irreversible. All test attempts, bookmarked questions, and account data will be permanently wiped.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                  Type <span className="text-rose-600 font-bold">DELETE</span> to confirm:
                </label>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value.toUpperCase())}
                  placeholder="DELETE"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-slate-900 dark:text-white text-xs font-bold text-center focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDeleteAccountModal(false)}
                  className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-50 dark:hover:bg-[#241D48] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleteConfirmText !== "DELETE" || isDeletingAccount}
                  onClick={async () => {
                    setIsDeletingAccount(true);
                    triggerHaptic("medium");
                    try {
                      try {
                        const { supabase } = await import("../lib/supabase");
                        const { data: sessionData } = await supabase.auth.getSession();
                        if (sessionData?.session?.access_token) {
                          await supabase.functions.invoke("delete-account", {
                            body: { confirm: "DELETE" },
                          });
                        }
                      } catch {}
                      if (onLogout) await Promise.resolve(onLogout());
                      safeClearLocalStorage();
                      safeClearSessionStorage();
                      await clearIndexedDB().catch(() => {});
                      setToastMessage("Account & data purged");
                      setShowDeleteAccountModal(false);
                      setTimeout(() => {
                        window.location.reload();
                      }, 800);
                    } catch (err) {
                      setToastMessage("Failed to delete all data");
                    } finally {
                      setIsDeletingAccount(false);
                    }
                  }}
                  className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs active:scale-95 transition-all"
                >
                  {isDeletingAccount ? "Deleting..." : "Permanently Delete"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Settings Modal */}
      {showSettingsModal && (
        <AppSettingsModal
          onClose={() => setShowSettingsModal(false)}
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          userProfile={activeProfile}
          onUpdateProfile={(updated) => {
            const merged = { ...activeProfile, ...updated };
            setActiveProfile(merged);
            saveUserProfile(merged);
            onUpdateProfile?.(merged);
          }}
          onNavigateTab={(tab) => {
            setShowSettingsModal(false);
            onNavigateTab?.(tab);
          }}
          onOpenAbout={() => {
            setShowSettingsModal(false);
            setShowAboutModal(true);
          }}
        />
      )}

      {/* Share Modal */}
      {shareData && (
        <ShareModal
          isOpen={Boolean(shareData)}
          onClose={() => setShareData(null)}
          data={shareData}
        />
      )}

      {/* Play Store Review Modal (ASO Booster) */}
      <PlayStoreReviewPromptModal
        isOpen={showReviewModal}
        onClose={() => setShowReviewModal(false)}
        appPackageName="com.rajexam.prep"
      />

      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[150] bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2 rounded-xl shadow-xl text-xs font-bold flex items-center gap-2"
          >
            <CheckCircle2 size={14} className="text-emerald-500" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ProfileTab;
