import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronLeft,
  ChevronRight,
  Home,
  LogOut,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import type { AdminPillar } from "../AdminTab";
import type { UserProfile } from "../../types";
import { AdminThemeToggle, type AdminThemeMode } from "./AdminThemeToggle";

export interface AdminMenuSubItem {
  id: string;
  label: string;
  keywords?: string;
  subTab: string;
  badge?: string;
  isLive?: boolean;
  featureOrConfig?: "features" | "ads" | "config_center";
}

export interface AdminMenuPillarItem {
  id: AdminPillar;
  shortTitle: string;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  badge?: string;
  category:
    | "Command"
    | "Content & Exams"
    | "Users & Growth"
    | "AI & System"
    | "Workspace"
    | "Exams & Community";
  subItems: AdminMenuSubItem[];
}

export interface AdminNavigationDestination {
  pillar: AdminPillar;
  subTab?: string;
  featureOrConfig?: "features" | "ads" | "config_center";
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
  /** 3-state theme (light/dark/amoled). Falls back to isDark binary when absent. */
  themeMode?: AdminThemeMode;
  onSetThemeMode?: (mode: AdminThemeMode) => void;
  canSyncCloud: boolean;
  pendingSyncCount: number;
  isSyncing: boolean;
  onSyncClick: () => void;
  onExitAdmin?: () => void;
  onSignOut: () => void;
}

const MENU_CATEGORIES: ReadonlyArray<AdminMenuPillarItem["category"]> = [
  "Command",
  "Content & Exams",
  "Users & Growth",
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
  themeMode,
  onSetThemeMode,
  onExitAdmin,
  onSignOut,
}) => {
  const navThemeMode: AdminThemeMode = themeMode ?? (isDark ? "dark" : "light");
  const [searchQuery, setSearchQuery] = React.useState("");
  React.useEffect(() => {
    if (!isMobileOpen) setSearchQuery("");
  }, [isMobileOpen]);

  React.useEffect(() => {
    if (!isMobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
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
  const adminInitial = (adminName.trim().charAt(0) || "A").toUpperCase();

  const handleSelect = (dest: AdminNavigationDestination, closeMobile = false) => {
    onSelectDestination(dest);
    if (closeMobile) onCloseMobile();
  };

  const renderNav = (compactMode: boolean, mobileMode: boolean) => {
    if (filteredPillars.length === 0) {
      return (
        <div className="px-3 py-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">No match found</p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="mt-3 text-sm font-semibold text-disha-purple dark:text-disha-purple-light cursor-pointer"
          >
            Clear search
          </button>
        </div>
      );
    }

    return (
      <div className={compactMode ? "space-y-2" : "space-y-5"}>
        {MENU_CATEGORIES.map((category) => {
          const items = filteredPillars.filter((p) => p.category === category);
          if (items.length === 0) return null;

          return (
            <section key={category} className="space-y-1.5">
              {!compactMode && (
                <p className="px-3 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                  {category}
                </p>
              )}
              <div className="space-y-1">
                {items.map((pillar) => {
                  const Icon = pillar.icon;
                  const isActive = activePillar === pillar.id;
                  const showSubItems = !compactMode && pillar.subItems.length > 0 && (isActive || isSearching);

                  return (
                    <div key={pillar.id} className="space-y-1">
                      <div
                        className={`flex items-center rounded-2xl transition-colors duration-150 ${
                          isActive
                            ? "bg-disha-purple/10 dark:bg-disha-purple/18 ring-1 ring-inset ring-disha-purple/20 dark:ring-disha-purple-light/25 shadow-xs"
                            : "hover:bg-slate-100/90 dark:hover:bg-ink-800/90"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelect({ pillar: pillar.id }, mobileMode)}
                          title={compactMode ? pillar.title : undefined}
                          aria-current={isActive ? "page" : undefined}
                          className={`flex-1 min-w-0 flex items-center gap-3 text-left rounded-2xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                            compactMode ? "justify-center h-11 px-0" : "px-2.5 min-h-[48px] py-2"
                          }`}
                        >
                          <span
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                              isActive
                                ? "bg-disha-purple text-white shadow-xs"
                                : "bg-slate-100 dark:bg-ink-800 text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            <Icon className="w-4 h-4" strokeWidth={2} />
                          </span>
                          {!compactMode && (
                            <>
                              <span
                                className={`flex-1 truncate text-[14px] ${
                                  isActive ? "font-bold text-slate-900 dark:text-white" : "font-semibold text-slate-700 dark:text-slate-200"
                                }`}
                              >
                                {pillar.title}
                              </span>
                              {pillar.badge && (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                                    isActive
                                      ? "bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light"
                                      : "bg-slate-100 dark:bg-ink-800 text-slate-500 dark:text-slate-400"
                                  }`}
                                >
                                  {pillar.badge}
                                </span>
                              )}
                            </>
                          )}
                        </button>
                      </div>

                      {showSubItems && (
                        <div className="ml-5 pl-2.5 border-l-2 border-disha-purple/20 dark:border-disha-purple-light/20 space-y-0.5 py-0.5">
                          {pillar.subItems.map((sub) => {
                            const subActive = activeSubItemId === sub.id;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() =>
                                  handleSelect(
                                    {
                                      pillar: pillar.id,
                                      subTab: sub.subTab,
                                      featureOrConfig: sub.featureOrConfig,
                                    },
                                    mobileMode
                                  )
                                }
                                className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-xl text-left text-[12.5px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                  subActive
                                    ? "bg-disha-purple text-white font-bold shadow-xs"
                                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-800 font-medium"
                                }`}
                              >
                                <span className="truncate">{sub.label}</span>
                                {sub.badge && (
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums shrink-0 ${
                                      subActive
                                        ? "bg-white/20 text-white"
                                        : "bg-slate-100 dark:bg-ink-700 text-slate-500 dark:text-slate-400"
                                    }`}
                                  >
                                    {sub.badge}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    );
  };

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen bg-white dark:bg-ink-900 border-r border-slate-200 dark:border-ink-600 transition-[width] duration-200 ease-out z-30 ${
          isDesktopCollapsed ? "w-[76px]" : "w-[280px]"
        }`}
        aria-label="Admin Desktop Sidebar"
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-ink-600 shrink-0">
          {!isDesktopCollapsed ? (
            <div className="min-w-0">
              <p className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">Disha Admin</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate capitalize">{roleLabel}</p>
            </div>
          ) : (
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-ink-800 text-slate-700 dark:text-slate-200 flex items-center justify-center font-semibold text-sm mx-auto">
              D
            </div>
          )}

          {!isDesktopCollapsed && (
            <button
              type="button"
              onClick={onToggleDesktopCollapse}
              className="w-9 h-9 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-ink-800 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              title="Collapse Menu"
              aria-label="Collapse Menu"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {isDesktopCollapsed && (
          <div className="px-3 pt-3">
            <button
              type="button"
              onClick={onToggleDesktopCollapse}
              className="w-full h-10 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-ink-800 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              title="Expand Menu"
              aria-label="Expand Menu"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {!isDesktopCollapsed && (
          <div className="px-3 pt-3 pb-1 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search menu..."
                aria-label="Filter admin menu sections"
                className="w-full h-10 pl-9 pr-9 rounded-xl bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-disha-purple/25 focus:border-disha-purple"
              />
              {isSearching && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-3 py-4 no-scrollbar" aria-label="Admin Navigation">
          {renderNav(isDesktopCollapsed, false)}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-ink-600 space-y-1 shrink-0">
          {isDesktopCollapsed ? (
            <div className="flex justify-center pb-1">
              <AdminThemeToggle mode={navThemeMode} onCycle={onToggleTheme} variant="icon" />
            </div>
          ) : (
            <AdminThemeToggle
              mode={navThemeMode}
              onCycle={onToggleTheme}
              onSelect={onSetThemeMode}
              variant="segmented"
              className="mb-2"
            />
          )}
          {onExitAdmin && (
            <button
              type="button"
              onClick={onExitAdmin}
              title="Return to Student App"
              className={`w-full flex items-center gap-3 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-800 hover:text-slate-900 dark:hover:text-white text-sm font-medium transition-colors cursor-pointer min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                isDesktopCollapsed ? "justify-center px-0" : "px-3"
              }`}
            >
              <Home className="w-4 h-4 shrink-0" />
              {!isDesktopCollapsed && <span>Student App</span>}
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            title="Sign Out"
            className={`w-full flex items-center gap-3 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 text-sm font-medium transition-colors cursor-pointer min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
              isDesktopCollapsed ? "justify-center px-0" : "px-3"
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!isDesktopCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {isMobileOpen && (
          <div id="admin-mobile-menu" className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Admin Navigation Menu">
            <motion.button
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-slate-950/35"
              onClick={onCloseMobile}
              aria-label="Close navigation menu backdrop"
              tabIndex={-1}
            />

            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 320 }}
              className="relative w-[86vw] max-w-[340px] h-full bg-white dark:bg-ink-900 border-r border-slate-200 dark:border-ink-600 shadow-xl flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
            >
              <div className="px-4 pt-4 pb-3 border-b border-slate-200 dark:border-ink-600 shrink-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-disha-purple text-white flex items-center justify-center font-semibold text-base shrink-0">
                      {adminInitial}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">{adminName}</p>
                      <p className="text-[12px] text-slate-500 dark:text-slate-400 truncate">{adminEmail}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onCloseMobile}
                    className="w-11 h-11 -mr-1 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-ink-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    aria-label="Close navigation menu"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <p className="mt-3 text-xs font-medium text-slate-500 dark:text-slate-400 capitalize">{roleLabel}</p>
              </div>

              <div className="px-4 pt-3 pb-2 shrink-0">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search menu..."
                    aria-label="Jump to any admin section"
                    className="w-full h-11 pl-9 pr-9 rounded-xl bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-disha-purple/25 focus:border-disha-purple"
                  />
                  {isSearching && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <nav className="flex-1 overflow-y-auto px-3 py-3 no-scrollbar" aria-label="Mobile Admin Navigation">
                {renderNav(false, true)}
              </nav>

              <div className="p-3 border-t border-slate-200 dark:border-ink-600 space-y-2 shrink-0 bg-white dark:bg-ink-900">
                <AdminThemeToggle
                  mode={navThemeMode}
                  onCycle={onToggleTheme}
                  onSelect={onSetThemeMode}
                  variant="segmented"
                />
                {onExitAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMobile();
                      onExitAdmin();
                    }}
                    className="w-full flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-ink-800 text-slate-800 dark:text-slate-100 text-sm font-medium cursor-pointer active:scale-[0.99] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <Home className="w-4 h-4" />
                    <span>Student App</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onSignOut();
                  }}
                  className="w-full flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-xl text-rose-600 dark:text-rose-400 text-sm font-medium hover:bg-rose-50 dark:hover:bg-rose-950/20 cursor-pointer active:scale-[0.99] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <LogOut className="w-4 h-4" />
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
