import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Search,
  ShieldCheck,
  Home,
  LogOut,
  RefreshCw,
  Sun,
  Moon,
  type LucideIcon,
} from "lucide-react";
import type { AdminPillar } from "../AdminTab";
import type { UserProfile } from "../../types";

export interface AdminMenuSubItem {
  id: string;
  label: string;
  keywords?: string;
  subTab: string;
  badge?: string;
  isLive?: boolean;
  featureOrConfig?: "features" | "ads" | "pdf" | "config" | "config_center";
  staffOrLeaderboard?: "staff" | "leaderboard";
  activeQATool?: "health" | "outdated";
}

export interface AdminMenuPillarItem {
  id: AdminPillar;
  shortTitle: string;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  badge?: string;
  category: "Workspace" | "Exams & Community" | "AI & System";
  subItems: AdminMenuSubItem[];
}

export interface AdminNavigationDestination {
  pillar: AdminPillar;
  subTab?: string;
  featureOrConfig?: "features" | "ads" | "pdf" | "config" | "config_center";
  staffOrLeaderboard?: "staff" | "leaderboard";
  activeQATool?: "health" | "outdated";
}

export interface AdminNavigationMenuProps {
  pillars: AdminMenuPillarItem[];
  activePillar: AdminPillar;
  activeSubItemId: string;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  isDesktopCollapsed: boolean;
  onToggleDesktopCollapse: () => void;
  onSelectDestination: (dest: AdminNavigationDestination) => void;
  userProfile: UserProfile | null;
  staffRole: string;
  isSuperAdmin: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  canSyncCloud: boolean;
  pendingSyncCount: number;
  isSyncing: boolean;
  onSyncClick: () => void;
  onExitAdmin?: () => void;
  onSignOut: () => void;
}

const MENU_CATEGORIES: ReadonlyArray<AdminMenuPillarItem["category"]> = [
  "Workspace",
  "Exams & Community",
  "AI & System",
];

/**
 * Filters pillars and sub-items by a search query while preserving matching groups.
 */
export function filterAdminMenuPillars(
  pillars: AdminMenuPillarItem[],
  rawQuery: string
): AdminMenuPillarItem[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return pillars;

  return pillars
    .map((pillar) => {
      const pillarMatches =
        pillar.title.toLowerCase().includes(q) ||
        pillar.shortTitle.toLowerCase().includes(q) ||
        pillar.subtitle.toLowerCase().includes(q);

      const matchingSubs = pillar.subItems.filter(
        (sub) =>
          sub.label.toLowerCase().includes(q) ||
          (sub.keywords ? sub.keywords.toLowerCase().includes(q) : false)
      );

      if (pillarMatches && matchingSubs.length === 0) {
        return pillar;
      }
      if (matchingSubs.length > 0) {
        return { ...pillar, subItems: matchingSubs };
      }
      return null;
    })
    .filter((item): item is AdminMenuPillarItem => item !== null);
}

export const AdminNavigationMenu: React.FC<AdminNavigationMenuProps> = ({
  pillars,
  activePillar,
  activeSubItemId,
  isMobileOpen,
  onCloseMobile,
  isDesktopCollapsed,
  onToggleDesktopCollapse,
  onSelectDestination,
  userProfile,
  staffRole,
  isSuperAdmin,
  isDark,
  onToggleTheme,
  canSyncCloud,
  pendingSyncCount,
  isSyncing,
  onSyncClick,
  onExitAdmin,
  onSignOut,
}) => {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [expandedPillars, setExpandedPillars] = React.useState<Record<string, boolean>>(() => ({
    [activePillar]: true,
  }));

  // Keep the currently active pillar expanded automatically when navigating.
  React.useEffect(() => {
    setExpandedPillars((prev) => (prev[activePillar] ? prev : { ...prev, [activePillar]: true }));
  }, [activePillar]);

  // Clear filter when mobile drawer closes so reopening starts clean.
  React.useEffect(() => {
    if (!isMobileOpen) {
      setSearchQuery("");
    }
  }, [isMobileOpen]);

  // Escape key closes mobile drawer cleanly.
  React.useEffect(() => {
    if (!isMobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseMobile();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const filteredPillars = React.useMemo(
    () => filterAdminMenuPillars(pillars, searchQuery),
    [pillars, searchQuery]
  );

  const isSearching = searchQuery.trim().length > 0;
  const roleLabel = isSuperAdmin ? "Super Admin" : staffRole ? staffRole.replace(/_/g, " ") : "Console";
  const adminName = userProfile?.name || "Administrator";
  const adminEmail = userProfile?.email || "admin@dishapyq.com";
  const adminInitial = adminName.charAt(0).toUpperCase() || "A";

  const toggleExpand = (pillarId: AdminPillar) => {
    setExpandedPillars((prev) => ({ ...prev, [pillarId]: !prev[pillarId] }));
  };

  const renderGroupedTree = (compactMode: boolean, isTouchLayout: boolean) => {
    if (filteredPillars.length === 0) {
      return (
        <div className="px-3 py-8 text-center space-y-2.5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            No sections match &ldquo;{searchQuery.trim()}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-[#241D48] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#31275E] transition-colors cursor-pointer"
          >
            Clear filter
          </button>
        </div>
      );
    }

    return MENU_CATEGORIES.map((category) => {
      const items = filteredPillars.filter((p) => p.category === category);
      if (items.length === 0) return null;

      return (
        <div key={category} className="space-y-1">
          {!compactMode && (
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
              {category}
            </p>
          )}

          <div className="space-y-0.5">
            {items.map((pillar) => {
              const Icon = pillar.icon;
              const isActive = activePillar === pillar.id;
              const hasSubItems = pillar.subItems.length > 0;
              const isExpanded = !compactMode && hasSubItems && (isSearching || Boolean(expandedPillars[pillar.id]));

              return (
                <div key={pillar.id} className="space-y-0.5">
                  <div
                    className={`relative flex items-center rounded-xl transition-colors duration-150 ${
                      isActive
                        ? "bg-[#7045D8]/10 dark:bg-[#7045D8]/20 text-[#7045D8] dark:text-[#A78BFA]"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-[#241D48]/70"
                    }`}
                  >
                    {/* Minimal active hairline rail indicator */}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-[#7045D8] dark:bg-[#A78BFA]"
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onSelectDestination({ pillar: pillar.id });
                        if (!compactMode && hasSubItems) {
                          setExpandedPillars((prev) => ({ ...prev, [pillar.id]: true }));
                        }
                      }}
                      title={compactMode ? pillar.title : undefined}
                      aria-current={isActive ? "page" : undefined}
                      className={`flex-1 flex items-center gap-2.5 min-w-0 text-left cursor-pointer rounded-xl transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] ${
                        compactMode
                          ? "justify-center px-0 py-2.5 min-h-[42px]"
                          : isTouchLayout
                          ? "pl-3 pr-1.5 py-2.5 min-h-[44px]"
                          : "pl-3 pr-1.5 py-2 min-h-[40px]"
                      }`}
                    >
                      <Icon
                        className={`w-[17px] h-[17px] shrink-0 ${
                          isActive
                            ? "text-[#7045D8] dark:text-[#A78BFA]"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                        strokeWidth={isActive ? 2.2 : 1.85}
                      />

                      {!compactMode && (
                        <>
                          <span
                            className={`text-[13px] truncate flex-1 ${
                              isActive
                                ? "font-bold text-[#7045D8] dark:text-[#A78BFA]"
                                : "font-semibold text-slate-700 dark:text-slate-200"
                            }`}
                          >
                            {pillar.title}
                          </span>

                          {pillar.badge && (
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                                isActive
                                  ? "bg-[#7045D8]/15 dark:bg-[#A78BFA]/20 text-[#7045D8] dark:text-[#A78BFA]"
                                  : "bg-slate-100 dark:bg-[#241D48] text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              {pillar.badge}
                            </span>
                          )}
                        </>
                      )}
                    </button>

                    {!compactMode && hasSubItems && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleExpand(pillar.id);
                        }}
                        aria-expanded={isExpanded}
                        aria-label={`${isExpanded ? "Collapse" : "Expand"} ${pillar.title} sections`}
                        className={`shrink-0 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-[#31275E]/60 transition-colors cursor-pointer mr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] ${
                          isTouchLayout ? "w-9 h-9" : "w-7 h-7"
                        }`}
                      >
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-150 ${
                            isExpanded ? "rotate-180 text-[#7045D8] dark:text-[#A78BFA]" : ""
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  {/* Minimal Hairline Sub-Sections Tree */}
                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.16, ease: "easeOut" }}
                        className="overflow-hidden"
                      >
                        <div className="ml-[18px] pl-2.5 border-l border-slate-200 dark:border-[#31275E] py-0.5 space-y-0.5">
                          {pillar.subItems.map((sub) => {
                            const isSubActive = isActive && activeSubItemId === sub.id;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() =>
                                  onSelectDestination({
                                    pillar: pillar.id,
                                    subTab: sub.subTab,
                                    featureOrConfig: sub.featureOrConfig,
                                    staffOrLeaderboard: sub.staffOrLeaderboard,
                                    activeQATool: sub.activeQATool,
                                  })
                                }
                                aria-current={isSubActive ? "location" : undefined}
                                className={`w-full flex items-center gap-2 rounded-lg text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] ${
                                  isTouchLayout ? "px-2.5 py-2 min-h-[40px]" : "px-2.5 py-1.5 min-h-[34px]"
                                } ${
                                  isSubActive
                                    ? "bg-[#7045D8]/10 dark:bg-[#7045D8]/20 text-[#7045D8] dark:text-[#A78BFA] font-bold"
                                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/70 dark:hover:bg-[#241D48]/60 font-medium"
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${
                                    isSubActive
                                      ? "bg-[#7045D8] dark:bg-[#A78BFA]"
                                      : "bg-slate-300 dark:bg-slate-600"
                                  }`}
                                />
                                <span className="text-xs truncate flex-1">{sub.label}</span>
                                {sub.isLive && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                                )}
                                {sub.badge && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#241D48] text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                                    {sub.badge}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      );
    });
  };

  return (
    <>
      {/* ================================================================= */}
      {/* 1. UNIFIED DESKTOP SIDEBAR (lg+)                                  */}
      {/* ================================================================= */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen border-r border-slate-200/90 dark:border-[#31275E] bg-white dark:bg-[#1B1536] transition-[width] duration-200 ease-out z-30 ${
          isDesktopCollapsed ? "w-[72px]" : "w-[264px]"
        }`}
        aria-label="Admin Desktop Sidebar"
      >
        {/* Minimal Brand Header */}
        <div className="h-16 px-3.5 flex items-center justify-between border-b border-slate-200/80 dark:border-[#31275E] shrink-0">
          {!isDesktopCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#7045D8] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4.5 h-4.5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-[13px] tracking-tight text-slate-900 dark:text-white truncate">
                    Disha Admin
                  </span>
                </div>
                <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 capitalize truncate">
                  {roleLabel}
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleDesktopCollapse}
            className={`w-9 h-9 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#241D48] hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer ${
              isDesktopCollapsed ? "mx-auto" : ""
            }`}
            title={isDesktopCollapsed ? "Expand Menu" : "Collapse Menu"}
            aria-label={isDesktopCollapsed ? "Expand Menu" : "Collapse Menu"}
          >
            {isDesktopCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Quick Jump Search (Desktop Expanded) */}
        {!isDesktopCollapsed && (
          <div className="px-3 pt-3 pb-1 shrink-0">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Quick jump..."
                aria-label="Filter admin menu sections"
                className="w-full h-9 pl-8 pr-8 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200/80 dark:border-[#31275E] text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#7045D8] dark:focus:border-[#A78BFA] transition-colors"
              />
              {isSearching && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear filter"
                  className="absolute right-2 w-5 h-5 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Navigation Tree */}
        <nav
          className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4 no-scrollbar"
          aria-label="Admin Navigation"
        >
          {renderGroupedTree(isDesktopCollapsed, false)}
        </nav>

        {/* Minimal Desktop Footer */}
        <div className="p-2.5 border-t border-slate-200/80 dark:border-[#31275E] space-y-1.5 shrink-0">
          {onExitAdmin && (
            <button
              type="button"
              onClick={onExitAdmin}
              title="Return to Student App"
              className={`w-full flex items-center gap-2.5 rounded-xl bg-slate-100/80 dark:bg-[#241D48] hover:bg-[#7045D8]/10 dark:hover:bg-[#7045D8]/20 text-slate-700 dark:text-slate-200 hover:text-[#7045D8] dark:hover:text-[#A78BFA] font-semibold text-xs transition-colors cursor-pointer min-h-[38px] ${
                isDesktopCollapsed ? "justify-center px-0" : "px-3"
              }`}
            >
              <Home className="w-4 h-4 shrink-0" />
              {!isDesktopCollapsed && <span className="truncate">Student App</span>}
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            title="Sign Out"
            className={`w-full flex items-center gap-2.5 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/25 font-semibold text-xs transition-colors cursor-pointer min-h-[38px] ${
              isDesktopCollapsed ? "justify-center px-0" : "px-3"
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!isDesktopCollapsed && <span className="truncate">Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* ================================================================= */}
      {/* 2. MOBILE SLIDE-OVER HAMBURGER DRAWER (< lg)                      */}
      {/* ================================================================= */}
      <AnimatePresence>
        {isMobileOpen && (
          <div
            className="lg:hidden fixed inset-0 z-50 flex"
            role="dialog"
            aria-modal="true"
            aria-label="Admin Navigation Menu"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
              onClick={onCloseMobile}
            />

            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 340 }}
              className="relative w-[84vw] max-w-[320px] bg-white dark:bg-[#1B1536] h-full flex flex-col border-r border-slate-200 dark:border-[#31275E] shadow-2xl z-10 pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
            >
              {/* Clean Minimal Header */}
              <div className="px-4 py-3.5 flex items-center justify-between border-b border-slate-200/80 dark:border-[#31275E] shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#7045D8] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4.5 h-4.5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-extrabold text-sm tracking-tight text-slate-900 dark:text-white truncate">
                        Disha Admin
                      </p>
                      <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-[#7045D8]/10 dark:bg-[#A78BFA]/15 text-[#7045D8] dark:text-[#A78BFA] shrink-0">
                        {roleLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {adminEmail}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onCloseMobile}
                  className="w-10 h-10 -mr-1 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#241D48] flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Compact Utility Strip (Admin Profile + Theme + Cloud Sync) */}
              <div className="px-3.5 pt-3 pb-2 flex items-center gap-2 shrink-0">
                <div className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200/80 dark:border-[#31275E]">
                  <div className="w-6 h-6 rounded-lg bg-[#7045D8] text-white flex items-center justify-center font-bold text-[11px] shrink-0">
                    {adminInitial}
                  </div>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {adminName}
                  </span>
                </div>

                {canSyncCloud && (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMobile();
                      onSyncClick();
                    }}
                    aria-label="Cloud Sync"
                    className={`h-9 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 transition-transform ${
                      pendingSyncCount > 0
                        ? "bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300"
                        : "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400"
                    }`}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                    <span className="tabular-nums">
                      {pendingSyncCount > 0 ? (pendingSyncCount > 99 ? "99+" : pendingSyncCount) : "Synced"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
                  className="w-9 h-9 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200/80 dark:border-[#31275E] flex items-center justify-center text-slate-700 dark:text-[#A78BFA] shrink-0 cursor-pointer active:scale-95 transition-transform"
                >
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-[#7045D8]" />}
                </button>
              </div>

              {/* Quick Jump Search */}
              <div className="px-3.5 pb-2 shrink-0">
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Jump to any section..."
                    aria-label="Jump to any admin section"
                    className="w-full h-10 pl-9 pr-9 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200/80 dark:border-[#31275E] text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#7045D8] dark:focus:border-[#A78BFA] transition-colors"
                  />
                  {isSearching && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable Grouped Navigation */}
              <nav
                className="flex-1 overflow-y-auto px-3 py-2 space-y-4 no-scrollbar"
                aria-label="Mobile Admin Navigation"
              >
                {renderGroupedTree(false, true)}
              </nav>

              {/* Sticky Minimal Footer */}
              <div className="p-3 border-t border-slate-200/80 dark:border-[#31275E] bg-slate-50/70 dark:bg-[#130E26]/70 flex items-center gap-2 shrink-0">
                {onExitAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMobile();
                      onExitAdmin();
                    }}
                    className="flex-1 flex items-center justify-center gap-1.5 h-11 px-3 rounded-xl bg-[#7045D8]/10 dark:bg-[#7045D8]/20 text-[#7045D8] dark:text-[#A78BFA] font-bold text-xs cursor-pointer active:scale-[0.98] transition-transform"
                  >
                    <Home className="w-4 h-4 shrink-0" />
                    <span className="truncate">Student App</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onSignOut}
                  className={`${
                    onExitAdmin ? "px-3.5" : "flex-1"
                  } flex items-center justify-center gap-1.5 h-11 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold text-xs cursor-pointer active:scale-[0.98] transition-transform`}
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Sign Out</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

export default AdminNavigationMenu;
