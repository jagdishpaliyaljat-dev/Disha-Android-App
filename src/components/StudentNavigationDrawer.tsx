import React, { useEffect, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import {
  X,
  BookOpen,
  Globe,
  RotateCcw,
  ClipboardCheck,
  Zap,
  Trophy,
  BarChart3,
  ScanLine,
  MonitorPlay,
  Newspaper,
  Info,
  HelpCircle,
  ShieldCheck,
  Flame,
  Download,
  ArrowRight,
  LogOut,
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
  attemptedCount,
  accuracy,
  correctCount,
  onNavigateTab,
  onOpenLiveBattle,
  onOpenLeaderboard,
  onOpenExamAnalyzer,
  onOpenLogin,
  onLogout,
}) => {
  const userName = !isAuthenticated ? "Guest Aspirant" : userProfile?.name || "Aspirant";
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
        { label: "PYQ Vault", icon: BookOpen, tab: "pyq_vault" },
        { label: "Current Affairs", icon: Globe, tab: "current_affairs" },
        { label: "Mistake Bank", icon: RotateCcw, tab: "wrong" },
      ],
    },
    {
      label: "Compete & Progress",
      items: [
        { label: "Test Series", icon: ClipboardCheck, tab: "test_series" },
        { label: "Live Quiz Battle", icon: Zap, action: onOpenLiveBattle },
        { label: "Weekly Leaderboard", icon: Trophy, action: onOpenLeaderboard },
        { label: "Performance Reports", icon: BarChart3, tab: "analytics" },
      ],
    },
    {
      label: "Tools & Info",
      items: [
        { label: "Paper Scanner / OMR", icon: ScanLine, action: onOpenExamAnalyzer },
        { label: "Video Notes AI (FREE)", icon: MonitorPlay, tab: "ai_notes" },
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
        className={`group w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
          isCurrent
            ? "bg-disha-purple/[0.08] dark:bg-disha-purple-light/[0.12] border-disha-purple/15 dark:border-disha-purple-light/20"
            : "border-transparent hover:bg-slate-100/80 dark:hover:bg-ink-800/80 active:bg-slate-200/70 dark:active:bg-ink-700"
        }`}
      >
        <Icon
          className={`w-[18px] h-[18px] shrink-0 transition-colors ${
            isCurrent
              ? "text-disha-purple dark:text-disha-purple-light"
              : "text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200"
          }`}
          strokeWidth={isCurrent ? 2 : 1.7}
        />
        <span
          className={`text-[13.5px] leading-tight truncate ${
            isCurrent
              ? "font-semibold text-disha-purple-deep dark:text-disha-purple-light"
              : "font-medium text-slate-700 dark:text-slate-200 group-hover:text-slate-900 dark:group-hover:text-white"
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
            className="relative w-[84vw] max-w-[312px] bg-white dark:bg-ink-900 h-full flex flex-col shadow-2xl z-10 overflow-hidden border-r border-slate-200/90 dark:border-ink-600"
          >
            {/* Identity header */}
            <div className="relative px-4 pt-[calc(16px+env(safe-area-inset-top,0px))] pb-4 border-b border-slate-200/80 dark:border-ink-600">
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                className="absolute top-3 right-3 w-10 h-10 rounded-xl hover:bg-slate-100 dark:hover:bg-ink-800 flex items-center justify-center text-slate-500 dark:text-slate-400 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Close drawer"
              >
                <X className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </button>

              {!isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => navigateAndClose(onOpenLogin)}
                  className="flex items-center gap-3 text-left pr-11 py-1 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  aria-label="Sign in to Disha PYQ"
                >
                  {avatar}
                  <span className="min-w-0">
                    <span className="block text-[15.5px] font-semibold tracking-[-0.01em] text-slate-900 dark:text-slate-50 truncate leading-tight">
                      Guest Aspirant
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1 leading-tight">
                      Progress save karne ke liye sign in karo
                    </span>
                  </span>
                </button>
              ) : (
                <>
                  <div className="flex items-center gap-3 pr-11 py-0.5">
                    {avatar}
                    <div className="min-w-0">
                      <h3 className="text-[15.5px] font-semibold tracking-[-0.01em] text-slate-900 dark:text-slate-50 truncate leading-tight">
                        {userName}
                      </h3>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1 leading-tight">
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          {isAdmin ? "Admin" : "Aspirant"}
                        </span>
                        {(userProfile?.streakDays ?? 0) > 0 && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium tabular-nums">
                              <Flame className="w-3.5 h-3.5" strokeWidth={2} />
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
                      className="mt-3.5 w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-ink-800/80 border border-slate-200/80 dark:border-ink-600/80 hover:border-disha-purple/40 dark:hover:border-disha-purple-light/40 flex items-center justify-between text-[13px] font-semibold text-disha-purple-deep dark:text-disha-purple-light transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      <span>Pehla test shuru karo</span>
                      <ArrowRight className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    </button>
                  ) : (
                    <div className="mt-3.5 grid grid-cols-3 divide-x divide-slate-200/80 dark:divide-ink-600/80 rounded-xl bg-slate-50/90 dark:bg-ink-800/60 border border-slate-200/70 dark:border-ink-600/70 py-2.5">
                      <div className="text-center px-2">
                        <p className="text-[15px] font-semibold text-slate-900 dark:text-slate-50 font-mono tabular-nums leading-tight">
                          {attemptedCount}
                        </p>
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                          Solved
                        </p>
                      </div>
                      <div className="text-center px-2">
                        <p className="text-[15px] font-semibold text-disha-purple dark:text-disha-purple-light font-mono tabular-nums leading-tight">
                          {accuracy}%
                        </p>
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                          Accuracy
                        </p>
                      </div>
                      <div className="text-center px-2">
                        <p className="text-[15px] font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums leading-tight">
                          {correctCount}
                        </p>
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                          Correct
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Scrollable navigation */}
            <nav aria-label="Primary" className="flex-1 min-h-0 overflow-y-auto px-3 py-3">
              {isInstallable && (
                  <button
                    type="button"
                    onClick={async () => {
                      await install();
                      onClose();
                    }}
                    className="mb-3 w-full min-h-[46px] flex items-center gap-3 px-3 py-2 rounded-xl bg-disha-purple/[0.08] dark:bg-disha-purple-light/[0.12] border border-disha-purple/20 dark:border-disha-purple-light/25 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    aria-label="Install Disha PYQ Web App"
                  >
                    <Download className="w-[18px] h-[18px] text-disha-purple dark:text-disha-purple-light shrink-0" strokeWidth={1.75} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13.5px] font-semibold text-disha-purple-deep dark:text-disha-purple-light leading-tight truncate">
                        Install Web App
                      </span>
                      <span className="block text-[11.5px] text-slate-500 dark:text-slate-400 leading-tight truncate mt-0.5">
                        Offline practice on home screen
                      </span>
                    </span>
                  </button>
              )}

              {groups.map((group) => (
                <div key={group.label} className="mt-5 first:mt-1">
                  <h4 className="text-[11.5px] font-semibold text-slate-500 dark:text-slate-400 px-3 pb-1.5">
                    {group.label}
                  </h4>
                  <div className="space-y-0.5">{group.items.map(renderItem)}</div>
                </div>
              ))}

              {isAdmin && (
                <div className="mt-5">
                  <h4 className="text-[11.5px] font-semibold text-slate-500 dark:text-slate-400 px-3 pb-1.5">
                    Admin
                  </h4>
                  <div className="space-y-0.5">
                    {renderItem({ label: "Admin Panel", icon: ShieldCheck, tab: "admin" })}
                  </div>
                </div>
              )}
            </nav>

            {/* Footer — Sign Out only (theme mode switcher removed) */}
            {isAuthenticated && (
              <div className="border-t border-slate-200/80 dark:border-ink-600 px-3 py-2.5 pb-[calc(10px+env(safe-area-inset-bottom,0px))]">
                <button
                  type="button"
                  onClick={() => navigateAndClose(onLogout)}
                  className="group w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-[13.5px] font-medium text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50/80 dark:hover:bg-rose-950/30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <LogOut className="w-[18px] h-[18px] shrink-0" strokeWidth={1.7} />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
