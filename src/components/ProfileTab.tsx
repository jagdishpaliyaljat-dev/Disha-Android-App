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
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import {
  EMAIL_PATTERN,
  formatIdentifierForDisplay,
  isSyntheticPhoneEmail,
  normalizeIndianMobile,
} from "../utils/authIdentifier";
import { triggerHaptic } from "../utils/audioFeedback";
import { getPublicShareOrigin } from "../config/siteConfig";
import { showAppToast } from "../utils/adminToast";
import {
  User,
  ChevronRight,
  Mail,
  Phone,
  Check,
  X,
  Edit2,
  AlertCircle,
  AlertTriangle,
  Trash2,
  LogIn,
  RefreshCw,
  Target,
  CheckCircle2,
  Crown,
  ArrowLeft,
  ChevronDown,
  Download,
  Upload,
} from "lucide-react";
import {
  downloadLocalProgressBackup,
  restoreLocalProgressBackupFromText,
} from "../utils/localProgressBackup";
import { motion, AnimatePresence } from "motion/react";
import ShareModal, { ShareData } from "./ShareModal";
import { AppSettingsModal } from "./AppSettingsModal";
import { PlayStoreReviewPromptModal } from "./PlayStoreReviewPromptModal";
import { AppLogo } from "./AppLogo";
import { UserAvatar } from "./ui/UserAvatar";
import { AppIcon } from "./ui/AppIcon";
import { ANIME_CHARACTERS, BattleAvatar } from "./battle/BattleAvatar";
import { isVipProgramEnabled } from "../services/payment/premiumConfigService";
import { useBackHandler } from "../hooks/useBackHandler";
import { SITE_CONFIG } from "../config/siteConfig";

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
  onBack?: () => void;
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
  onBack,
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
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [isPurgingCache, setIsPurgingCache] = useState(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [initialEditFocus, setInitialEditFocus] = useState<"name" | "exam" | "email">("name");
  const [shareData, setShareData] = useState<ShareData | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const activeDialogRef = useRef<HTMLDivElement | null>(null);

  useBackHandler(showEditProfileModal, () => setShowEditProfileModal(false));
  useBackHandler(showSettingsModal, () => setShowSettingsModal(false));
  useBackHandler(showAboutModal, () => setShowAboutModal(false));
  useBackHandler(showDeleteAccountModal, () => setShowDeleteAccountModal(false));
  useBackHandler(showReviewModal, () => setShowReviewModal(false));
  useBackHandler(showCacheResetConfirm, () => setShowCacheResetConfirm(false));
  useBackHandler(showResetConfirm, () => {
    setShowResetConfirm(false);
    setResetConfirmText("");
  });
  useBackHandler(Boolean(shareData), () => setShareData(null));

  const isAnyInlineModalOpen =
    showEditProfileModal ||
    showResetConfirm ||
    showCacheResetConfirm ||
    showAboutModal ||
    showDeleteAccountModal;

  useEffect(() => {
    if (!isAnyInlineModalOpen) {
      const prev = lastFocusedRef.current;
      if (prev && prev.isConnected) {
        prev.focus();
      }
      lastFocusedRef.current = null;
      return;
    }

    if (!lastFocusedRef.current && document.activeElement instanceof HTMLElement) {
      lastFocusedRef.current = document.activeElement;
    }

    const dialog = activeDialogRef.current;
    if (!dialog) return;

    let target: HTMLElement | null = null;
    if (showEditProfileModal) {
      const focusId =
        initialEditFocus === "exam"
          ? "profile-edit-exam"
          : initialEditFocus === "email"
          ? "profile-edit-email"
          : "profile-edit-name";
      target = dialog.querySelector<HTMLElement>(`#${focusId}`);
    } else if (showResetConfirm) {
      target = dialog.querySelector<HTMLElement>("#profile-reset-confirm");
    } else if (showDeleteAccountModal) {
      target = dialog.querySelector<HTMLElement>("#profile-delete-confirm");
    }

    if (!target) {
      target = dialog.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
    }
    target?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowEditProfileModal(false);
        setShowResetConfirm(false);
        setResetConfirmText("");
        setShowCacheResetConfirm(false);
        setShowAboutModal(false);
        setShowDeleteAccountModal(false);
        return;
      }
      if (e.key !== "Tab") return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [
    isAnyInlineModalOpen,
    showEditProfileModal,
    showResetConfirm,
    showCacheResetConfirm,
    showAboutModal,
    showDeleteAccountModal,
    initialEditFocus,
  ]);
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
  const [editPhotoURL, setEditPhotoURL] = useState<string>("");
  const [editTargetExam, setEditTargetExam] = useState("");
  const [editDailyGoal, setEditDailyGoal] = useState<number>(30);
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editProfileError, setEditProfileError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  useEffect(() => {
    if (activeProfile) {
      setEditName(activeProfile.name || "");
      setEditPhotoURL(activeProfile.photoURL || "");
      setEditTargetExam(activeProfile.targetExam || "RPSC RAS Pre");
      setEditDailyGoal(activeProfile.dailyGoalQuestions || settings.dailyGoal || 30);
      setEditPhone(
        activeProfile.phone ||
          (isSyntheticPhoneEmail(activeProfile.email)
            ? formatIdentifierForDisplay(activeProfile.email)
            : "")
      );
      setEditEmail(
        activeProfile.email && !isSyntheticPhoneEmail(activeProfile.email)
          ? activeProfile.email
          : ""
      );
    }
  }, [activeProfile, settings.dailyGoal]);

  const guestCustomName =
    activeProfile?.name &&
    !["Student", "Guest Aspirant", "अतिथि छात्र (Guest)"].includes(activeProfile.name.trim())
      ? activeProfile.name
      : null;
  const userName = !isAuthenticated
    ? guestCustomName || "Guest Aspirant"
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

  const profileCompletion = useMemo(() => {
    const items = [
      Boolean(activeProfile?.name && activeProfile.name !== "Student" && activeProfile.name !== "Guest Aspirant"),
      Boolean(activeProfile?.targetExam && activeProfile.targetExam !== "Competitive Exams & General Studies"),
      Boolean(activeProfile?.phone || (activeProfile?.email && !isSyntheticPhoneEmail(activeProfile.email))),
      Boolean((activeProfile?.dailyGoalQuestions || settings.dailyGoal || 30) > 0),
    ];
    const done = items.filter(Boolean).length;
    return { done, total: items.length, percent: Math.round((done / items.length) * 100) };
  }, [activeProfile, settings.dailyGoal]);

  useEffect(() => {
    const anyModalOpen =
      showEditProfileModal ||
      showResetConfirm ||
      showCacheResetConfirm ||
      showAboutModal ||
      showDeleteAccountModal;
    if (!anyModalOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (showDeleteAccountModal) setShowDeleteAccountModal(false);
      else if (showAboutModal) setShowAboutModal(false);
      else if (showCacheResetConfirm) setShowCacheResetConfirm(false);
      else if (showResetConfirm) {
        setShowResetConfirm(false);
        setResetConfirmText("");
      } else if (showEditProfileModal) {
        setShowEditProfileModal(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    showEditProfileModal,
    showResetConfirm,
    showCacheResetConfirm,
    showAboutModal,
    showDeleteAccountModal,
  ]);

  const showToast = (msg: string) => {
    showAppToast(msg, "success");
  };

  const handleShareInvite = () => {
    triggerHaptic("light");
    setShareData({
      title: "Disha PYQ — Exam Preparation Platform",
      text: `Hello! I am preparing for ${activeProfile.targetExam || "Rajasthan Competitive Exams"} on Disha PYQ with authentic previous year questions and live mock tests. Join me:`,
      url: getPublicShareOrigin(),
      category: "Study Group Invite",
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingProfile) return;
    setEditProfileError(null);

    const nextName = editName.trim() || "Aspirant";
    const nextPhotoURL = editPhotoURL.trim() || undefined;
    const nextExam = editTargetExam.trim() || "RPSC RAS Pre";
    const nextGoal = Number(editDailyGoal) || 30;
    const rawPhone = editPhone.trim();
    const rawEmail = editEmail.trim();

    let normalizedPhone: string | undefined;
    if (rawPhone) {
      const parsed = normalizeIndianMobile(rawPhone);
      if (!parsed) {
        setEditProfileError("Please enter a valid 10-digit Indian mobile number.");
        return;
      }
      normalizedPhone = parsed;
    }

    if (rawEmail && !EMAIL_PATTERN.test(rawEmail)) {
      setEditProfileError("Please enter a valid email address.");
      return;
    }

    let finalEmail = activeProfile.email || "";
    let emailConfirmationPending = false;
    if (rawEmail && (!isAuthenticated || !isSupabaseConfigured())) {
      finalEmail = rawEmail;
    }

    if (
      isAuthenticated &&
      isSupabaseConfigured() &&
      activeProfile.id &&
      activeProfile.id !== "guest" &&
      activeProfile.id !== "student_default"
    ) {
      setIsSavingProfile(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user && session.user.id === activeProfile.id) {
          const emailChanged = Boolean(rawEmail && rawEmail.toLowerCase() !== String(session.user.email || "").toLowerCase());

          // Check/persist phone first so duplicate mobile constraint is caught cleanly
          const profileUpdatePayload: Record<string, any> = {
            display_name: nextName,
            phone: normalizedPhone || null,
            updated_at: new Date().toISOString(),
          };
          const { error: profileDbErr } = await supabase
            .from("profiles")
            .update(profileUpdatePayload)
            .eq("id", activeProfile.id);

          if (profileDbErr) {
            if (/duplicate|unique|23505/i.test(profileDbErr.message || "")) {
              setEditProfileError("This mobile number is already linked to another account.");
              setIsSavingProfile(false);
              return;
            }
            setEditProfileError(profileDbErr.message || "Unable to update profile.");
            setIsSavingProfile(false);
            return;
          }

          const authPayload: Record<string, any> = {
            data: {
              full_name: nextName,
              phone: normalizedPhone || null,
              avatar_url: nextPhotoURL || null,
            },
          };
          if (emailChanged) {
            authPayload.email = rawEmail;
          }

          const { data: authUpdateData, error: authErr } = await supabase.auth.updateUser(authPayload);
          if (authErr) {
            setEditProfileError(authErr.message || "Unable to link email or mobile.");
            setIsSavingProfile(false);
            return;
          }

          if (emailChanged) {
            const updatedAuthEmail = authUpdateData?.user?.email;
            const pendingNewEmail = (authUpdateData?.user as any)?.new_email;
            if (updatedAuthEmail && updatedAuthEmail.toLowerCase() === rawEmail.toLowerCase()) {
              finalEmail = updatedAuthEmail;
              await supabase
                .from("profiles")
                .update({ email: updatedAuthEmail, updated_at: new Date().toISOString() })
                .eq("id", activeProfile.id);
            } else if (pendingNewEmail) {
              emailConfirmationPending = true;
            } else {
              finalEmail = rawEmail;
              await supabase
                .from("profiles")
                .update({ email: rawEmail, updated_at: new Date().toISOString() })
                .eq("id", activeProfile.id);
            }
          }
        } else if (rawEmail) {
          finalEmail = rawEmail;
        }
      } catch (err: any) {
        setEditProfileError(err?.message || "Failed to save account changes.");
        setIsSavingProfile(false);
        return;
      } finally {
        setIsSavingProfile(false);
      }
    }

    const updated: UserProfile = {
      ...activeProfile,
      name: nextName,
      photoURL: nextPhotoURL,
      email: finalEmail,
      phone: normalizedPhone,
      targetExam: nextExam,
      dailyGoalQuestions: nextGoal,
    };
    setActiveProfile(updated);
    saveUserProfile(updated);
    onUpdateProfile?.(updated);
    onUpdateSettings({ dailyGoal: nextGoal });
    setShowEditProfileModal(false);
    showToast(
      emailConfirmationPending
        ? "Profile saved! Check your new email inbox to confirm linking."
        : "Profile updated successfully!"
    );
  };

  return (
    <div
      className="flex flex-col w-full min-h-full bg-[var(--disha-bg-canvas)] dark:bg-ink-900 pb-2 selection:bg-disha-purple selection:text-white"
      id="profile-tab"
    >
      {/* ─────────────────────────────────────────────────────────────
          1. CLEAN RESPONSIVE HEADER (Non-overlapping on mobile & web)
      ───────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 bg-white dark:bg-ink-900 border-b border-[var(--disha-border-subtle)] dark:border-ink-700/80 select-none w-full max-w-full transition-ui pt-[env(safe-area-inset-top,0px)]">
        <div className="min-h-14 px-2 sm:px-6 lg:px-8 py-1.5 max-w-6xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                if (typeof onBack === "function") {
                  onBack();
                } else if (typeof onNavigateTab === "function") {
                  onNavigateTab("home");
                } else if (typeof window !== "undefined" && window.history.length > 1) {
                  window.history.back();
                }
              }}
              className="m3-press md:hidden w-12 h-12 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label="Back to Home"
            >
              <ArrowLeft className="w-[22px] h-[22px]" strokeWidth={1.9} />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight truncate">
                Profile
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* App & Practice Settings */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setShowSettingsModal(true);
              }}
              className="m3-press min-h-[48px] px-3 rounded-full flex items-center justify-center gap-1.5 text-slate-800 dark:text-slate-100 active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label="App & Practice Settings"
              title="Settings"
            >
              <AppIcon name="settings" size={22} />
              <span className="text-xs font-bold">Settings</span>
            </button>
          </div>
        </div>
      </header>

      {/* ─────────────────────────────────────────────────────────────
          2. MAIN CONTENT CONTAINER (PRIORITIZED ARCHITECTURE)
      ───────────────────────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="px-4 sm:px-6 lg:px-8 pt-4 space-y-4 max-w-6xl mx-auto w-full"
      >
        {/* 1. HERO ASPIRANT IDENTITY & STATS CARD */}
        <section
          aria-label="Aspirant Profile Summary"
          className="bg-white dark:bg-ink-800 p-3.5 rounded-2xl border border-[var(--disha-border-subtle)]/70 dark:border-ink-700 relative overflow-hidden space-y-2"
        >
          {/* Top Identity Row: Avatar · Name/Role/Contact · Edit */}
          <div className="flex items-center gap-2.5">
            <div className="relative shrink-0">
              <div
                className={`w-11 h-11 rounded-full transition-ui ${
                  isVipActive
                    ? "p-[2px] ring-2 ring-amber-400/70"
                    : "ring-1 ring-slate-200 dark:ring-ink-600"
                }`}
              >
                <div className="w-full h-full rounded-full overflow-hidden bg-slate-100 dark:bg-ink-900 flex items-center justify-center">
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
                  className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full text-white flex items-center justify-center shadow-xs border-2 border-white dark:border-ink-800 bg-disha-purple"
                >
                  <Crown size={10} />
                </span>
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-50 tracking-tight truncate leading-tight">
                  {userName}
                </h2>
                {isAdmin ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-disha-purple/10 text-disha-purple-deep dark:bg-disha-purple/25 dark:text-disha-purple-light text-xs font-semibold shrink-0">
                    <Crown size={11} className="text-amber-600 dark:text-amber-400" />
                    Admin
                  </span>
                ) : !isAuthenticated ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500/12 text-amber-800 dark:text-amber-300 text-xs font-semibold shrink-0">
                    Guest
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-disha-purple/10 text-disha-purple-deep dark:bg-disha-purple/25 dark:text-disha-purple-light text-xs font-semibold shrink-0">
                    Aspirant
                  </span>
                )}
              </div>

              {activeProfile?.email && !isSyntheticPhoneEmail(activeProfile.email) && (
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 min-w-0">
                  <Mail size={12} className="shrink-0" />
                  <span className="truncate">{activeProfile.email}</span>
                  <CheckCircle2 size={12} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                </div>
              )}

              {(activeProfile?.phone || isSyntheticPhoneEmail(activeProfile?.email)) && (
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 min-w-0">
                  <Phone size={12} className="shrink-0" />
                  <span className="truncate tabular-nums">
                    {activeProfile?.phone || formatIdentifierForDisplay(activeProfile?.email)}
                  </span>
                  <CheckCircle2 size={12} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                </div>
              )}
            </div>

            <button
              type="button"
              aria-label="Edit Profile"
              onClick={() => {
                triggerHaptic("light");
                setEditProfileError(null);
                setInitialEditFocus("name");
                setShowEditProfileModal(true);
              }}
              className="min-h-[40px] px-2.5 rounded-xl bg-slate-50 dark:bg-ink-900/70 border border-slate-200 dark:border-ink-600 hover:border-disha-purple/40 hover:bg-disha-purple/8 text-slate-700 dark:text-slate-200 hover:text-disha-purple-deep dark:hover:text-disha-purple-light text-xs font-semibold flex items-center gap-1 transition-ui cursor-pointer shrink-0 active:scale-95"
            >
              <Edit2 size={13} />
              <span>Edit</span>
            </button>
          </div>

          {/* Target Exam & Profile Completion Row (Flat Tonal Inset) */}
          <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-ink-900/70 px-2.5 py-0.5">
            <button
              type="button"
              aria-label="Change Target Exam"
              onClick={() => {
                triggerHaptic("light");
                setEditProfileError(null);
                setInitialEditFocus("exam");
                setShowEditProfileModal(true);
              }}
              className="min-h-[40px] flex items-center gap-2 text-left min-w-0 flex-1 rounded-lg hover:text-disha-purple-deep dark:hover:text-disha-purple-light transition-ui cursor-pointer"
            >
              <span className="w-6 h-6 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                <Target size={13} />
              </span>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                  Target exam
                </div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {activeProfile?.targetExam || "RPSC RAS Pre"}
                </div>
              </div>
            </button>

            <div className="shrink-0 pl-2.5 border-l border-[var(--disha-border-subtle)] dark:border-ink-600 text-right">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                Profile {profileCompletion.done}/{profileCompletion.total} complete
              </div>
            </div>
          </div>

          {/* Recovery Nudge for Mobile-only accounts without linked email */}
          {isAuthenticated && isSyntheticPhoneEmail(activeProfile?.email) && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setEditProfileError(null);
                setInitialEditFocus("email");
                setShowEditProfileModal(true);
              }}
              className="min-h-[44px] w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-left hover:bg-amber-100/80 dark:hover:bg-amber-950/50 transition-ui cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Mail size={14} className="text-amber-700 dark:text-amber-400 shrink-0" />
                <span className="text-xs font-medium text-amber-900 dark:text-amber-200 truncate">
                  Add your email for password reset
                </span>
              </div>
              <span className="text-xs font-semibold text-disha-purple-deep dark:text-disha-purple-light shrink-0">
                Add Email →
              </span>
            </button>
          )}

          {/* Study Stats Summary Strip (Flat Divided Surface) */}
          <div className="rounded-xl bg-slate-50 dark:bg-ink-900/70 grid grid-cols-2 divide-x divide-[var(--disha-border-subtle)] dark:divide-ink-600 py-1.5">
            <div className="px-2.5 text-center">
              <div className="text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums leading-tight">
                {attemptedCount}
              </div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Questions solved
              </div>
            </div>
            <div className="px-2.5 text-center">
              <div className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums leading-tight">
                {accuracyPercent}%
              </div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Accuracy
              </div>
            </div>
          </div>

          {/* Guest Mode Sign-In Banner */}
          {!isAuthenticated && (
            <div className="pt-2 border-t border-slate-100 dark:border-ink-600/60 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                Sign in to sync your progress, bookmarks, and live rank.
              </p>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("medium");
                  onOpenLogin?.();
                }}
                className="min-h-[44px] px-4 py-2 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-semibold shadow-xs active:scale-95 transition-ui flex items-center gap-1.5 cursor-pointer shrink-0"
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
            className={`relative overflow-hidden p-4 rounded-[20px] border shadow-card flex items-center justify-between gap-3 ${
 isVipActive
 ? "disha-vip-active-gradient border-emerald-400/40 text-white"
 : "disha-vip-gradient border-disha-purple/40 text-white"
 }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <AppIcon name="vip-crown" size={25} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold tracking-tight text-white flex items-center gap-1.5">
                  {isVipActive ? "VIP Pass Active" : "Unlock Disha VIP Pass"}
                  {isVipActive && <CheckCircle2 size={14} className="text-emerald-200 shrink-0" />}
                </h3>
                <p className="text-xs font-medium text-white/90 truncate mt-0.5">
                  {isVipActive
                    ? vipValidTill
                      ? `Valid until: ${vipValidTill}`
                      : "All premium features & ad-free experience active"
                    : "PYQs, AI Tutor & Ad-Free"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("medium");
                onOpenPremium?.();
              }}
              className="min-h-[44px] px-3.5 py-2 bg-white text-disha-purple-deep hover:bg-slate-100 rounded-xl text-xs font-bold active:scale-95 transition-ui shrink-0 cursor-pointer shadow-xs flex items-center gap-1"
            >
              <span>{isVipActive ? "Details" : "Upgrade"}</span>
              <ChevronRight size={14} />
            </button>
          </section>
        )}

        {/* Navigation shortcuts live in the drawer + BottomNav — not repeated in Profile. */}

        {/* ─────────────────────────────────────────────────────────────
            4. GROUP 1: COMMUNITY & FEEDBACK
        ───────────────────────────────────────────────────────────── */}
        <section className="space-y-1.5">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 px-1">
            Community & Sharing
          </h3>
          <div className="bg-white dark:bg-ink-800 rounded-2xl border border-[var(--disha-border-subtle)] dark:border-ink-700 overflow-hidden divide-y divide-slate-100 dark:divide-ink-700/70">
            <button
              type="button"
              onClick={handleShareInvite}
              className="m3-press w-full min-h-[54px] flex items-center justify-between p-3.5 hover:bg-slate-50 dark:hover:bg-ink-700/50 transition-ui cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-disha-purple/10 flex items-center justify-center shrink-0">
                  <AppIcon name="invite-friends" size={24} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">Invite Friends</span>
                  <span className="text-xs text-slate-600 dark:text-slate-300 block mt-0.5">WhatsApp, Telegram & more invite options</span>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-500 dark:text-slate-400 group-hover:text-disha-purple transition-ui shrink-0" />
            </button>

            {/* Telegram Channel (restored from prod main — P0 reconcile) */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                window.open("https://t.me/disha2020_official", "_blank", "noopener,noreferrer");
              }}
              className="m3-press w-full min-h-[54px] flex items-center justify-between p-3.5 hover:bg-slate-50 dark:hover:bg-ink-700/50 transition-ui cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-sky-500/10 flex items-center justify-center shrink-0">
                  <AppIcon name="telegram" size={26} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                    Join Telegram Channel
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-300 block mt-0.5">Exam alerts & new PYQ updates</span>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-500 dark:text-slate-400 group-hover:text-disha-purple transition-ui shrink-0" />
            </button>

            {/* Rate on Google Play */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setShowReviewModal(true);
              }}
              className="m3-press w-full min-h-[54px] flex items-center justify-between p-3.5 hover:bg-slate-50 dark:hover:bg-ink-700/50 transition-ui cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-ink-700 flex items-center justify-center shrink-0">
                  <AppIcon name="play-store" size={24} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                    Rate the App
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-300 block mt-0.5">Rate us on Google Play</span>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-500 dark:text-slate-400 group-hover:text-disha-purple transition-ui shrink-0" />
            </button>
          </div>
        </section>

        {/* ─────────────────────────────────────────────────────────────
            5. GROUP 2: LEGAL & TRANSPARENCY (With Section Header)
        ───────────────────────────────────────────────────────────── */}
        <section className="space-y-1.5">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 px-1">
            Legal & Support
          </h3>
          <div className="bg-white dark:bg-ink-800 rounded-2xl border border-[var(--disha-border-subtle)] dark:border-ink-700 overflow-hidden transition-ui">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setIsLegalExpanded((prev) => !prev);
              }}
              aria-expanded={isLegalExpanded}
              className="m3-press w-full min-h-[52px] flex items-center justify-between p-3 hover:bg-slate-50 dark:hover:bg-ink-700/50 transition-ui cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-disha-purple/10 flex items-center justify-center shrink-0">
                  <AppIcon name="privacy-shield" size={24} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                    Policies, Privacy &amp; Support
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 text-slate-500 dark:text-slate-400 group-hover:text-disha-purple transition-ui ml-2">
                <ChevronDown
                  size={18}
                  className={`transition-transform duration-200 ${
 isLegalExpanded ? "rotate-180 text-disha-purple" : ""
 }`}
                />
              </div>
            </button>

            <AnimatePresence>
              {isLegalExpanded && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="border-t border-slate-100 dark:border-ink-600/60 bg-slate-50/50 dark:bg-ink-900/60 divide-y divide-slate-100 dark:divide-ink-600/40"
                >
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      onNavigateTab?.("privacy-policy");
                    }}
                    className="w-full min-h-[48px] flex items-center justify-between p-3 pl-5 hover:bg-white dark:hover:bg-ink-700/80 transition-ui cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-emerald-600/10 flex items-center justify-center shrink-0">
                        <AppIcon name="privacy-shield" size={20} />
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                        Privacy Policy
                      </span>
                    </div>
                    <ChevronRight size={16} className="text-slate-500 dark:text-slate-400 group-hover:text-emerald-500 transition-ui shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      onNavigateTab?.("terms-of-service");
                    }}
                    className="w-full min-h-[48px] flex items-center justify-between p-3 pl-5 hover:bg-white dark:hover:bg-ink-700/80 transition-ui cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-ink-700 flex items-center justify-center shrink-0">
                        <AppIcon name="terms-doc" size={20} />
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                        Terms of Service
                      </span>
                    </div>
                    <ChevronRight size={16} className="text-slate-500 dark:text-slate-400 group-hover:text-slate-600 transition-ui shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      onNavigateTab?.("disclaimer");
                    }}
                    className="w-full min-h-[48px] flex items-center justify-between p-3 pl-5 hover:bg-white dark:hover:bg-ink-700/80 transition-ui cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center shrink-0">
                        <AppIcon name="disclaimer-alert" size={20} />
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                        Government Disclaimer
                      </span>
                    </div>
                    <ChevronRight size={16} className="text-slate-500 dark:text-slate-400 group-hover:text-amber-500 transition-ui shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setShowAboutModal(true);
                    }}
                    className="w-full min-h-[48px] flex items-center justify-between p-3 pl-5 hover:bg-white dark:hover:bg-ink-700/80 transition-ui cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-disha-purple/10 flex items-center justify-center shrink-0">
                        <AppIcon name="about-info" size={20} />
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                        About Disha PYQ
                      </span>
                    </div>
                    <ChevronRight size={16} className="text-slate-500 dark:text-slate-400 group-hover:text-disha-purple transition-ui shrink-0" />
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
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 px-1">
            Account &amp; Data
          </h3>

          {/* Safe Account Actions */}
          <div className="bg-white dark:bg-ink-800 rounded-2xl border border-[var(--disha-border-subtle)] dark:border-ink-700 overflow-hidden divide-y divide-slate-100 dark:divide-ink-700/70">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                try {
                  const res = downloadLocalProgressBackup();
                  showAppToast(
                    res.keyCount > 0
                      ? `बैकअप डाउनलोड हो गया (${res.filename})`
                      : "कोई लोकल प्रोग्रेस डेटा नहीं मिला।",
                    res.keyCount > 0 ? "success" : "info"
                  );
                } catch {
                  showAppToast("बैकअप डाउनलोड करने में समस्या आई।", "error");
                }
              }}
              className="m3-press w-full min-h-[52px] flex items-center justify-between p-3 hover:bg-slate-50 dark:hover:bg-ink-700/50 transition-ui cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <Download size={18} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                    Export My Progress
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block truncate">
                    Save local quiz history &amp; wrong bank as JSON
                  </span>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-500 dark:text-slate-400 group-hover:text-disha-purple transition-ui shrink-0" />
            </button>

            <label className="m3-press w-full min-h-[52px] flex items-center justify-between p-3 hover:bg-slate-50 dark:hover:bg-ink-700/50 transition-ui cursor-pointer text-left group">
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    const text = await file.text();
                    const res = restoreLocalProgressBackupFromText(text);
                    if (res.ok) {
                      triggerHaptic("success");
                      showAppToast(
                        `प्रोग्रेस रिस्टोर हो गई (${res.restoredKeys.length} sections) — पेज रिफ्रेश हो रहा है।`,
                        "success"
                      );
                      setTimeout(() => window.location.reload(), 900);
                    } else {
                      showAppToast(res.error || "रिस्टोर असफल रहा।", "error");
                    }
                  } catch {
                    showAppToast("फ़ाइल पढ़ने में समस्या आई।", "error");
                  }
                }}
              />
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Upload size={18} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                    Restore My Progress
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block truncate">
                    Import a saved DishaPYQ backup JSON file
                  </span>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-500 dark:text-slate-400 group-hover:text-disha-purple transition-ui shrink-0" />
            </label>

            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setShowCacheResetConfirm(true);
              }}
              className="m3-press w-full min-h-[52px] flex items-center justify-between p-3 hover:bg-slate-50 dark:hover:bg-ink-700/50 transition-ui cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-ink-700 flex items-center justify-center shrink-0">
                  <AppIcon name="clear-cache" size={24} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                    Clear Offline Cache
                  </span>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-500 dark:text-slate-400 group-hover:text-disha-purple transition-ui shrink-0" />
            </button>

          </div>

          {/* Sign Out — standalone, separated from data actions */}
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onLogout?.();
              }}
              className="m3-press w-full min-h-[52px] flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-700 hover:bg-slate-50 dark:hover:bg-ink-700/50 transition-ui cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-disha-purple/10 flex items-center justify-center shrink-0">
                  <AppIcon name="sign-out" size={24} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                    Sign Out
                  </span>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-500 dark:text-slate-400 group-hover:text-disha-purple transition-ui shrink-0" />
            </button>
          )}

          {/* Collapsible Danger Zone */}
          <div className="bg-white dark:bg-ink-800 rounded-2xl border border-rose-200/70 dark:border-rose-900/40 overflow-hidden transition-ui">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setIsDataControlsExpanded((prev) => !prev);
              }}
              aria-expanded={isDataControlsExpanded}
              className="m3-press w-full min-h-[52px] flex items-center justify-between p-3 hover:bg-rose-50/40 dark:hover:bg-rose-950/20 transition-ui cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 flex items-center justify-center shrink-0">
                  <AppIcon name="danger-reset" size={24} />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-rose-700 dark:text-rose-400 block truncate">
                    Reset &amp; Delete Account
                  </span>
                </div>
              </div>
              <ChevronDown
                size={18}
                className={`text-rose-500 dark:text-rose-400 transition-transform duration-200 shrink-0 ${
 isDataControlsExpanded ? "rotate-180 text-rose-600" : ""
 }`}
              />
            </button>

            <AnimatePresence>
              {isDataControlsExpanded && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="border-t border-rose-100 dark:border-rose-900/40 bg-rose-50/20 dark:bg-ink-900/60 divide-y divide-rose-100 dark:divide-rose-900/30"
                >
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setShowResetConfirm(true);
                    }}
                    className="w-full min-h-[50px] flex items-center justify-between p-3 pl-5 hover:bg-rose-50/60 dark:hover:bg-rose-950/30 transition-ui cursor-pointer text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-rose-500/10 flex items-center justify-center shrink-0">
                        <AppIcon name="reset-progress" size={20} />
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-400 truncate">
                        Reset Progress
                      </span>
                    </div>
                    <ChevronRight size={16} className="text-rose-500/80 shrink-0" />
                  </button>

                  {isAuthenticated && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("medium");
                        setDeleteAccountError(null);
                        setShowDeleteAccountModal(true);
                        setDeleteConfirmText("");
                      }}
                      className="w-full min-h-[50px] flex items-center justify-between p-3 pl-5 hover:bg-rose-50/60 dark:hover:bg-rose-950/30 transition-ui cursor-pointer text-left group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-rose-500/10 flex items-center justify-center shrink-0">
                          <AppIcon name="delete-account" size={20} />
                        </div>
                        <span className="text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-400 truncate">
                          Permanently Delete Account
                        </span>
                      </div>
                      <ChevronRight size={16} className="text-rose-500 shrink-0" />
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* Minimal Footer */}
        <div className="text-center pt-2 pb-6 space-y-2.5 select-none">
          <div className="flex items-center justify-center gap-3" aria-label="Social Media">
            {[
              {
                label: "Telegram",
                url: SITE_CONFIG.telegramChannelUrl,
                icon: <AppIcon name="telegram" size={28} loading="lazy" />,
              },
              {
                label: "YouTube",
                url: SITE_CONFIG.youtubeUrl,
                icon: <AppIcon name="youtube" size={28} loading="lazy" />,
              },
              {
                label: "Instagram",
                url: SITE_CONFIG.instagramUrl,
                icon: <AppIcon name="instagram" size={28} loading="lazy" />,
              },
              {
                label: "X",
                url: SITE_CONFIG.xUrl,
                icon: <AppIcon name="x" size={28} loading="lazy" />,
              },
            ].map((item) =>
              item.url ? (
                <a
                  key={item.label}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={item.label}
                  title={item.label}
                  className="w-9 h-9 rounded-full flex items-center justify-center hover:scale-110 active:scale-95 transition-ui"
                >
                  {item.icon}
                </a>
              ) : (
                <span
                  key={item.label}
                  aria-label={`${item.label} (Coming soon)`}
                  title={`${item.label} (Coming soon)`}
                  className="w-8 h-8 rounded-full bg-slate-100/80 dark:bg-ink-800/60 border border-[var(--disha-border-subtle)] dark:border-ink-700 flex items-center justify-center text-[var(--disha-text-muted)] dark:text-slate-500"
                >
                  {item.icon}
                </span>
              )
            )}
          </div>
          <div className="space-y-1">
            <p className="text-xs font-bold text-disha-purple dark:text-disha-purple-light">
              Disha PYQ • Rajasthan Exam Specialist
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              RPSC • RSMSSB • REET • CET • Patwar • SI
            </p>
          </div>
        </div>
      </motion.div>

      {/* ─────────────────────────────────────────────────────────────
          4. POPUPS & ACTION MODALS
      ───────────────────────────────────────────────────────────── */}

      {/* Edit Profile Modal */}
      {showEditProfileModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 "
            onClick={() => setShowEditProfileModal(false)}
          />
          <motion.div
            ref={activeDialogRef}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            role="dialog"
            aria-modal="true"
            aria-label="Edit Profile"
            className="relative bg-white dark:bg-ink-800 rounded-[20px] p-5 w-full max-w-sm max-h-[90dvh] overflow-y-auto border border-slate-200 dark:border-ink-600 shadow-pop space-y-4"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-ink-600">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-disha-purple/10 text-disha-purple flex items-center justify-center">
                  <User size={16} />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  Edit Aspirant Profile
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowEditProfileModal(false)}
                className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-ui cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3.5">
              {/* Avatar Picker */}
              <div>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Profile Avatar
                </span>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                  <button
                    type="button"
                    aria-label="Use default initial avatar"
                    aria-pressed={!editPhotoURL}
                    onClick={() => {
                      triggerHaptic("light");
                      setEditPhotoURL("");
                    }}
                    className={`shrink-0 flex flex-col items-center p-1.5 min-w-[56px] min-h-[44px] rounded-xl border transition-ui cursor-pointer ${
                      !editPhotoURL
                        ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light"
                        : "bg-slate-50 dark:bg-ink-900 border-slate-200 dark:border-ink-600 hover:bg-slate-100 dark:hover:bg-ink-700"
                    }`}
                  >
                    <UserAvatar name={editName || userName} sizeClassName="w-10 h-10" />
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-1">
                      Default
                    </span>
                  </button>
                  {ANIME_CHARACTERS.map((char) => {
                    const isSelected = editPhotoURL === char.avatarUrl;
                    return (
                      <button
                        key={char.id}
                        type="button"
                        aria-label={`Select ${char.name} avatar`}
                        aria-pressed={isSelected}
                        onClick={() => {
                          triggerHaptic("light");
                          setEditPhotoURL(char.avatarUrl);
                        }}
                        className={`shrink-0 flex flex-col items-center p-1.5 min-w-[56px] min-h-[44px] rounded-xl border transition-ui cursor-pointer ${
                          isSelected
                            ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple dark:border-disha-purple-light"
                            : "bg-slate-50 dark:bg-ink-900 border-slate-200 dark:border-ink-600 hover:bg-slate-100 dark:hover:bg-ink-700"
                        }`}
                      >
                        <BattleAvatar avatar={char.avatarUrl} name={char.name} size="md" />
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-1 max-w-[52px] truncate">
                          {char.name.split(" ")[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="profile-edit-name" className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Full Name
                </label>
                <input
                  id="profile-edit-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Your Name"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-medium text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple"
                />
              </div>

              <div>
                <label htmlFor="profile-edit-exam" className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Target Exam
                </label>
                <select
                  id="profile-edit-exam"
                  value={POPULAR_TARGET_EXAMS.includes(editTargetExam) ? editTargetExam : "__other__"}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditTargetExam(val === "__other__" ? "" : val);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-medium text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple cursor-pointer"
                >
                  {POPULAR_TARGET_EXAMS.map((exam) => (
                    <option key={exam} value={exam}>
                      {exam}
                    </option>
                  ))}
                  <option value="__other__">Other (Custom)</option>
                </select>

                {!POPULAR_TARGET_EXAMS.includes(editTargetExam) && (
                  <input
                    id="profile-edit-exam-custom"
                    type="text"
                    value={editTargetExam}
                    onChange={(e) => setEditTargetExam(e.target.value)}
                    placeholder="e.g. RPSC RAS Pre"
                    aria-label="Custom Target Exam"
                    className="w-full mt-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-medium text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple"
                  />
                )}
              </div>

              {isAuthenticated && (
                <div className="grid grid-cols-1 gap-3 pt-1 border-t border-slate-100 dark:border-ink-600">
                  <div>
                    <label htmlFor="profile-edit-phone" className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Mobile Number (Dual Login)
                    </label>
                    <input
                      id="profile-edit-phone"
                      type="tel"
                      inputMode="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      disabled={isSavingProfile}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-medium text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label htmlFor="profile-edit-email" className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Email Address (Dual Login &amp; Reset)
                    </label>
                    <input
                      id="profile-edit-email"
                      type="email"
                      inputMode="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      placeholder="student@example.com"
                      disabled={isSavingProfile}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-medium text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple disabled:opacity-60"
                    />
                  </div>
                </div>
              )}

              {editProfileError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {editProfileError}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSavingProfile}
                  onClick={() => setShowEditProfileModal(false)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-xl border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-ink-700 transition-ui disabled:opacity-60 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold shadow-xs active:scale-95 transition-ui disabled:opacity-60 cursor-pointer"
                >
                  {isSavingProfile ? "Saving..." : "Save Profile"}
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
            className="fixed inset-0 bg-black/60 "
            onClick={() => setShowResetConfirm(false)}
          />
          <motion.div
            ref={activeDialogRef}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            role="dialog"
            aria-modal="true"
            aria-label="Reset Study Progress"
            className="relative bg-white dark:bg-ink-800 rounded-[20px] p-5 w-full max-w-sm border border-rose-200 dark:border-rose-900/40 shadow-pop space-y-3.5 text-center"
          >
            <div className="w-12 h-12 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Reset Study Progress?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                This will reset your question attempts, streaks, and analytics. This cannot be undone.
              </p>
            </div>

            <div>
              <label htmlFor="profile-reset-confirm" className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Type <span className="text-rose-600 font-bold">RESET</span> to confirm:
              </label>
              <input
                id="profile-reset-confirm"
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value.toUpperCase())}
                placeholder="RESET"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-rose-300 dark:border-rose-800 text-center text-xs font-bold text-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowResetConfirm(false);
                  setResetConfirmText("");
                }}
                className="flex-1 min-h-[44px] py-2.5 rounded-xl border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-ink-700 transition-ui cursor-pointer"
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
                className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs active:scale-95 transition-ui cursor-pointer"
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
            className="fixed inset-0 bg-black/60 "
            onClick={() => setShowCacheResetConfirm(false)}
          />
          <motion.div
            ref={activeDialogRef}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            role="dialog"
            aria-modal="true"
            aria-label="Clear Offline Cache"
            className="relative bg-white dark:bg-ink-800 rounded-[20px] p-5 w-full max-w-sm border border-slate-200 dark:border-ink-600 shadow-pop space-y-3.5 text-center"
          >
            <div className="w-12 h-12 rounded-xl bg-disha-purple/10 text-disha-purple flex items-center justify-center mx-auto">
              <RefreshCw size={24} className={isPurgingCache ? "animate-spin" : ""} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Clear Offline Cache?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Local cached questions will be refreshed from the server.
              </p>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={isPurgingCache}
                onClick={() => setShowCacheResetConfirm(false)}
                className="flex-1 min-h-[44px] py-2.5 rounded-xl border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-ink-700 transition-ui disabled:opacity-60 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPurgingCache}
                onClick={async () => {
                  setIsPurgingCache(true);
                  triggerHaptic("light");
                  try {
                    const { clearQuestionBankCache } = await import("../utils/questionBankCache");
                    await clearQuestionBankCache().catch(() => {});
                    try {
                      if (typeof window !== "undefined" && window.localStorage) {
                        const cacheKeys: string[] = [];
                        for (let i = 0; i < window.localStorage.length; i++) {
                          const k = window.localStorage.key(i);
                          if (
                            k &&
                            (k.startsWith("disha2020_mcqs_") ||
                              k.startsWith("disha2020_mcq_") ||
                              k.startsWith("disha2020_bulk_mcqs") ||
                              k.startsWith("quizpro_mcqs_") ||
                              k.startsWith("quizpro_mcq_") ||
                              k.startsWith("quizpro_bulk_mcqs") ||
                              k === "disha2020_r2_curriculum_hash_v1" ||
                              k === "disha_remote_snapshot_etag_v1" ||
                              k === "disha_remote_snapshot_checked_at_v1")
                          ) {
                            cacheKeys.push(k);
                          }
                        }
                        cacheKeys.forEach((k) => {
                          try {
                            window.localStorage.removeItem(k);
                          } catch {}
                        });
                      }
                    } catch {}
                    if (typeof window !== "undefined" && "caches" in window) {
                      const names = await window.caches.keys().catch(() => [] as string[]);
                      await Promise.all(
                        names
                          .filter((n) => /static-quiz|r2|curriculum/i.test(n))
                          .map((n) => window.caches.delete(n).catch(() => false))
                      );
                    }
                    setShowCacheResetConfirm(false);
                    showToast("Offline question cache refreshed. Your progress & login are safe!");
                    setTimeout(() => window.location.reload(), 800);
                  } finally {
                    setIsPurgingCache(false);
                  }
                }}
                className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep disabled:opacity-60 text-white text-xs font-bold shadow-xs active:scale-95 transition-ui cursor-pointer"
              >
                {isPurgingCache ? "Purging..." : "Purge & Refresh"}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* About Modal */}
      {showAboutModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 "
            onClick={() => setShowAboutModal(false)}
          />
          <motion.div
            ref={activeDialogRef}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            role="dialog"
            aria-modal="true"
            aria-label="About Disha PYQ"
            className="relative bg-white dark:bg-ink-800 rounded-[20px] p-5 w-full max-w-sm border border-slate-200 dark:border-ink-600 shadow-pop space-y-3.5"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-ink-600">
              <AppLogo size="sm" variant="horizontal" showTagline={true} />
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowAboutModal(false)}
                className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-ui cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>
                <strong>Disha PYQ</strong> is a high-yield previous year question practice platform designed for Rajasthan competitive exams.
              </p>

              {/* Mandatory Non-Government Disclaimer */}
              <div className="p-2.5 rounded-xl bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300 font-medium flex items-start gap-1.5">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span><strong>Disclaimer:</strong> Disha PYQ is an independent educational app and is not affiliated with or endorsed by RPSC, RSMSSB, or any Rajasthan government agency.</span>
              </div>

              <div className="space-y-1.5 pt-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <div className="flex items-center gap-2">
                  <Check size={14} className="text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>RPSC 5th Option (Option E) Standard Compliance</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check size={14} className="text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>25+ Years Verified Question Bank &amp; Explanations</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check size={14} className="text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>AI Weakness Analysis &amp; Topic Radar</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAboutModal(false)}
              className="w-full min-h-[44px] py-2.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold active:scale-95 transition-ui cursor-pointer"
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
              className="fixed inset-0 bg-black/60 "
              onClick={() => setShowDeleteAccountModal(false)}
            />
            <motion.div
              ref={activeDialogRef}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              role="dialog"
              aria-modal="true"
              aria-label="Delete Account and Data"
              className="relative w-full max-w-sm bg-white dark:bg-ink-800 rounded-[20px] p-5 shadow-pop border border-rose-200 dark:border-rose-900/40 z-10 space-y-3.5"
            >
              <div className="w-12 h-12 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center mx-auto">
                <Trash2 size={24} />
              </div>

              <div className="text-center">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Delete Account &amp; Data?
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  This action is permanent and irreversible. All test attempts, bookmarked questions, and account data will be permanently wiped.
                </p>
              </div>

              <div>
                <label htmlFor="profile-delete-confirm" className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Type <span className="text-rose-600 font-bold">DELETE</span> to confirm:
                </label>
                <input
                  id="profile-delete-confirm"
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value.toUpperCase())}
                  placeholder="DELETE"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-900 dark:text-white text-xs font-bold text-center focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              {deleteAccountError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {deleteAccountError}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDeleteAccountModal(false)}
                  className="flex-1 min-h-[44px] py-2.5 rounded-xl border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-ink-700 transition-ui cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleteConfirmText !== "DELETE" || isDeletingAccount}
                  onClick={async () => {
                    setIsDeletingAccount(true);
                    setDeleteAccountError(null);
                    triggerHaptic("medium");
                    try {
                      // Audit P1-12: previously the delete-account result was
                      // ignored (errors swallowed by catch{}), local data was
                      // wiped, and "Account & data purged" was shown even when
                      // the server delete had FAILED. Now a failed server
                      // delete aborts the whole flow with an error — nothing
                      // is wiped locally and no fake success is shown.
                      const { supabase } = await import("../lib/supabase");
                      const { data: sessionData } = await supabase.auth.getSession();
                      const accessToken = sessionData?.session?.access_token;
                      const isRealAccount = Boolean(
                        isAuthenticated ||
                        (user && user.id && user.id !== "guest" && user.id !== "student_default")
                      );
                      if (accessToken) {
                        const { data: deleteData, error: deleteError } = await supabase.functions.invoke("delete-account", {
                          body: { confirm: "DELETE" },
                        });
                        if (deleteError) {
                          throw new Error(deleteError.message || "Server rejected account deletion");
                        }
                        if (deleteData && typeof deleteData === "object" && (deleteData as any).success === false) {
                          throw new Error((deleteData as any).error || "Server rejected account deletion");
                        }
                      } else if (isRealAccount) {
                        // Real account but no usable session — the server-side
                        // account still exists. Do not pretend it was deleted.
                        throw new Error("Your session has expired. Please log in again and retry account deletion.");
                      }
                      // Guest (no server account): local purge below is complete.
                      if (onLogout) await Promise.resolve(onLogout());
                      safeClearLocalStorage();
                      safeClearSessionStorage();
                      await clearIndexedDB().catch(() => {});
                      showAppToast("Account & data purged", "success");
                      setShowDeleteAccountModal(false);
                      setTimeout(() => {
                        window.location.reload();
                      }, 800);
                    } catch (err) {
                      const message =
                        err instanceof Error && err.message
                          ? err.message
                          : "Failed to delete all data";
                      setDeleteAccountError(message);
                      showAppToast(message, "error");
                    } finally {
                      setIsDeletingAccount(false);
                    }
                  }}
                  className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs active:scale-95 transition-ui cursor-pointer"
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
    </div>
  );
};

export default ProfileTab;
