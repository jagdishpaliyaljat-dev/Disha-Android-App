import React, { useEffect, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import {
  X,
  BookOpen,
  Zap,
  FileText,
  RotateCcw,
  Target,
  Trophy,
  BarChart3,
  User,
  Scan,
  Newspaper,
  Info,
  HelpCircle,
  ShieldCheck,
  LogIn,
  LogOut,
  Flame,
  LayoutDashboard,
  Download,
  Moon,
  Sun,
  Sparkles,
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import { ActiveTab, AppSettings, UserProfile } from "../types";
import { UserAvatar } from "./ui/UserAvatar";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface StudentNavigationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: ActiveTab;
  userProfile?: UserProfile | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  settings?: AppSettings;
  attemptedCount: number;
  accuracy: number;
  correctCount: number;
  onNavigateTab: (tab: ActiveTab) => void;
  onOpenLiveBattle: () => void;
  onOpenLeaderboard: () => void;
  onOpenExamAnalyzer: () => void;
  onOpenApiSettings?: () => void;
  onToggleDarkMode?: () => void;
  onSetThemeMode?: (mode: "light" | "dark" | "amoled") => void;
  onOpenLogin: () => void;
  onLogout: () => void;
}

type DrawerItem = {
  label: string;
  icon: LucideIcon;
  tab?: ActiveTab;
  action?: () => void;
};

export const StudentNavigationDrawer: React.FC<StudentNavigationDrawerProps> = ({
  isOpen,
  onClose,
  activeTab,
  userProfile,
  isAuthenticated,
  isAdmin,
  settings,
  attemptedCount,
  accuracy,
  correctCount,
  onNavigateTab,
  onOpenLiveBattle,
  onOpenLeaderboard,
  onOpenExamAnalyzer,
  onOpenLogin,
  onSetThemeMode,
  onLogout,
}) => {
  const userName = !isAuthenticated ? "Guest Aspirant" : userProfile?.name || "Aspirant";
  const themeMode: "light" | "dark" | "amoled" = settings?.amoledBlack ? "amoled" : settings?.darkMode ? "dark" : "light";
  const { isInstallable, install } = usePWAInstall();
  const prefersReducedMotion = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Focus management, Escape to close, Tab trap, and body scroll lock while open.
  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus({ preventScroll: true });
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusables = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  const navigateAndClose = (fn: () => void) => {
    fn();
    onClose();
  };

  const groups: { label: string; items: DrawerItem[] }[] = [
    {
      label: "Practice",
      items: [
        { label: "Dashboard", icon: LayoutDashboard, tab: "home" },
        { label: "Subjects & Syllabus", icon: BookOpen, tab: "topics" },
        { label: "Live Tests", icon: Zap, tab: "live_tests" },
        { label: "PYQ Vault", icon: FileText, tab: "pyq_vault" },
        { label: "Mistake Bank", icon: RotateCcw, tab: "wrong" },
      ],
    },
    {
      label: "Compete & Progress",
      items: [
        { label: "Live Quiz Battle", icon: Target, action: onOpenLiveBattle },
        { label: "Weekly Leaderboard", icon: Trophy, action: onOpenLeaderboard },
        { label: "Performance Reports", icon: BarChart3, tab: "analytics" },
        { label: "My Profile", icon: User, tab: "profile" },
      ],
    },
    {
      label: "Tools & Info",
      items: [
        { label: "Paper Scanner / OMR", icon: Scan, action: onOpenExamAnalyzer },
        { label: "Exam News & Guides", icon: Newspaper, tab: "news" },
        { label: "About Disha PYQ", icon: Info, tab: "about" },
        { label: "Help & Support", icon: HelpCircle, tab: "contact" },
      ],
    },
  ];

  const renderItem = (item: DrawerItem) => {
    const isCurrent = !!item.tab && activeTab === item.tab;
    const Icon = item.icon;
    return (
      <button
        key={item.label}
        type="button"
        onClick={() =>
          navigateAndClose(() => {
            if (item.action) {
              item.action();
            } else if (item.tab) {
              onNavigateTab(item.tab);
            }
          })
        }
        aria-current={isCurrent ? "page" : undefined}
        className={`group w-full min-h-[48px] flex items-center gap-3.5 px-3 py-2 rounded-xl text-left transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
          isCurrent
            ? "bg-disha-purple/10 dark:bg-disha-purple-light/10"
            : "hover:bg-slate-100 dark:hover:bg-ink-800 active:bg-slate-200/70 dark:active:bg-ink-700"
        }`}
      >
        <Icon
          className={`w-5 h-5 shrink-0 ${
            isCurrent
              ? "text-disha-purple dark:text-disha-purple-light"
              : "text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300"
          }`}
          strokeWidth={1.8}
        />
        <span
          className={`text-sm truncate ${
            isCurrent
              ? "font-semibold text-disha-purple dark:text-disha-purple-light"
              : "font-medium text-slate-700 dark:text-slate-200"
          }`}
        >
          {item.label}
        </span>
      </button>
    );
  };

  const avatar = (
    <div className="w-11 h-11 rounded-full ring-1 ring-slate-200 dark:ring-ink-600 overflow-hidden bg-slate-100 dark:bg-ink-700 shrink-0">
      <UserAvatar name={userName} photoURL={userProfile?.photoURL} sizeClassName="w-full h-full" />
    </div>
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex" role="dialog" aria-modal="true" aria-label="Navigation Menu">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.2 }}
            className="fixed inset-0 bg-slate-950/50"
            onClick={onClose}
          />

          <motion.div
            ref={panelRef}
            initial={prefersReducedMotion ? { opacity: 0 } : { x: "-100%" }}
            animate={prefersReducedMotion ? { opacity: 1 } : { x: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { x: "-100%" }}
            transition={prefersReducedMotion ? { duration: 0.15 } : { type: "spring", damping: 32, stiffness: 280 }}
            className="relative w-[85vw] max-w-[320px] bg-white dark:bg-ink-900 h-full flex flex-col shadow-2xl z-10 overflow-hidden border-r border-slate-200/70 dark:border-ink-600"
          >
            {/* Flat header — no purple flood, no overlapping card */}
            <div className="relative px-5 pt-[calc(16px+env(safe-area-inset-top,0px))] pb-4 border-b border-slate-200/70 dark:border-ink-600">
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                className="absolute top-3 right-3 w-11 h-11 rounded-full hover:bg-slate-100 dark:hover:bg-ink-800 flex items-center justify-center text-slate-500 dark:text-slate-400 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Close drawer"
              >
                <X className="w-5 h-5" />
              </button>

              {!isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => navigateAndClose(onOpenLogin)}
                  className="flex items-center gap-3.5 text-left pr-12 py-1 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  aria-label="Sign in to Disha PYQ"
                >
                  {avatar}
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold text-slate-900 dark:text-slate-50 truncate leading-tight">
                      Guest Aspirant
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-tight">
                      Progress save karne ke liye sign in karo
                    </span>
                  </span>
                </button>
              ) : (
                <>
                  <div className="flex items-center gap-3.5 pr-12 py-1">
                    {avatar}
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-50 truncate leading-tight">
                        {userName}
                      </h3>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-tight">
                        <span>{isAdmin ? "Admin" : "Aspirant"}</span>
                        {(userProfile?.streakDays ?? 0) > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                              <Flame className="w-3.5 h-3.5" />
                              {userProfile?.streakDays} day streak
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {attemptedCount === 0 ? (
                    <button
                      type="button"
                      onClick={() => navigateAndClose(() => onNavigateTab("topics"))}
                      className="mt-3.5 inline-flex items-center gap-1.5 min-h-[44px] px-1 text-sm font-semibold text-disha-purple dark:text-disha-purple-light rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      Pehla test shuru karo
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <div className="mt-4 grid grid-cols-3 divide-x divide-slate-200 dark:divide-ink-600">
                      <div className="text-center px-2">
                        <p className="text-[15px] font-semibold text-slate-900 dark:text-slate-50 font-mono tabular-nums leading-tight">
                          {attemptedCount}
                        </p>
                        <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500 mt-1">
                          Solved
                        </p>
                      </div>
                      <div className="text-center px-2">
                        <p className="text-[15px] font-semibold text-disha-purple dark:text-disha-purple-light font-mono tabular-nums leading-tight">
                          {accuracy}%
                        </p>
                        <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500 mt-1">
                          Accuracy
                        </p>
                      </div>
                      <div className="text-center px-2">
                        <p className="text-[15px] font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums leading-tight">
                          {correctCount}
                        </p>
                        <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500 mt-1">
                          Correct
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Scrollable navigation — min-h-0 lets the list actually use the remaining height */}
            <nav aria-label="Primary" className="flex-1 min-h-0 overflow-y-auto px-3 py-3">
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    await install();
                    onClose();
                  }}
                  className="w-full min-h-[48px] flex items-center gap-3.5 px-3 py-2 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/10 border border-disha-purple/20 dark:border-disha-purple-light/25 text-left transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  aria-label="Install Disha PYQ Web App"
                >
                  <Download className="w-5 h-5 shrink-0 text-disha-purple dark:text-disha-purple-light" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-disha-purple-deep dark:text-disha-purple-light leading-tight truncate">
                      Install Web App
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                      Offline practice on home screen
                    </span>
                  </span>
                  <span className="text-[11px] font-semibold bg-disha-purple/15 dark:bg-disha-purple-light/20 text-disha-purple-deep dark:text-disha-purple-light px-2 py-0.5 rounded-full shrink-0">
                    Install
                  </span>
                </button>
              )}

              {groups.map((group) => (
                <div key={group.label} className="mt-4 first:mt-1">
                  <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500 px-3 pb-1.5">
                    {group.label}
                  </h4>
                  <div className="space-y-0.5">{group.items.map(renderItem)}</div>
                </div>
              ))}

              {isAdmin && (
                <div className="mt-4">
                  <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500 px-3 pb-1.5">
                    Admin
                  </h4>
                  <div className="space-y-0.5">
                    {renderItem({ label: "Admin Panel", icon: ShieldCheck, tab: "admin" })}
                  </div>
                </div>
              )}
            </nav>

            {/* Compact footer */}
            <div className="border-t border-slate-200/70 dark:border-ink-600 px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))]">
              <div className="space-y-2.5">
                {onSetThemeMode && (
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600" role="group" aria-label="Theme mode">
                    {([
                      { mode: "light", label: "Light", Icon: Sun },
                      { mode: "dark", label: "Dark", Icon: Moon },
                      { mode: "amoled", label: "AMOLED", Icon: Sparkles },
                    ] as const).map(({ mode, label, Icon }) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onSetThemeMode(mode)}
                        aria-pressed={themeMode === mode}
                        className={`min-h-[44px] rounded-lg flex items-center justify-center gap-1.5 text-xs font-semibold transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                          themeMode === mode
                            ? "bg-disha-purple text-white shadow-xs"
                            : "text-slate-600 dark:text-slate-300 active:scale-95"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                {!isAuthenticated ? (
                  <button
                    type="button"
                    onClick={() => navigateAndClose(onOpenLogin)}
                    className="w-full min-h-[48px] rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Sign in to Disha PYQ</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigateAndClose(onLogout)}
                    className="w-full min-h-[48px] rounded-xl bg-transparent border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 text-sm font-medium flex items-center justify-center gap-2 active:scale-[0.99] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
