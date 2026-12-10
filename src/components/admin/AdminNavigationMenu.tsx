import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronDown,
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
  onExitAdmin,
  onSignOut,
}) => {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [expandedPillars, setExpandedPillars] = React.useState<Record<string, boolean>>(() => ({
    [activePillar]: true,
  }));

  React.useEffect(() => {
    setExpandedPillars((prev) => (prev[activePillar] ? prev : { ...prev, [activePillar]: true }));
  }, [activePillar]);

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

  const toggleExpand = (pillarId: AdminPillar) => {
    setExpandedPillars((prev) => ({ ...prev, [pillarId]: !prev[pillarId] }));
  };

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
            className="mt-3 text-sm font-semibold text-[#7045D8] dark:text-[#A78BFA] cursor-pointer"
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
                <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
                  {category}
                </p>
              )}
              <div className="space-y-1">
                {items.map((pillar) => {
                  const Icon = pillar.icon;
                  const isActive = activePillar === pillar.id;
                  const hasSubItems = pillar.subItems.length > 0;
                  const isExpanded = !compactMode && hasSubItems && (isSearching || Boolean(expandedPillars[pillar.id]));

                  return (
                    <div key={pillar.id}>
                      <div
                        className={`flex items-center rounded-2xl transition-colors ${
                          isActive ? "bg-[#7045D8]/10 dark:bg-[#7045D8]/16" : "hover:bg-slate-100 dark:hover:bg-[#1B1536]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            handleSelect({ pillar: pillar.id }, mobileMode);
                            if (!compactMode && hasSubItems) {
                              setExpandedPillars((prev) => ({ ...prev, [pillar.id]: true }));
                            }
                          }}
                          title={compactMode ? pillar.title : undefined}
                          aria-current={isActive ? "page" : undefined}
                          className={`flex-1 min-w-0 flex items-center gap-3 text-left rounded-2xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] ${
                            compactMode ? "justify-center h-11 px-0" : "px-3 min-h-[48px] py-2.5"
                          }`}
                        >
                          <Icon
                            className={`w-5 h-5 shrink-0 ${
                              isActive ? "text-[#7045D8] dark:text-[#A78BFA]" : "text-slate-500 dark:text-slate-400"
                            }`}
                            strokeWidth={1.8}
                          />
                          {!compactMode && (
                            <>
                              <span
                                className={`flex-1 truncate text-[15px] ${
                                  isActive ? "font-semibold text-slate-900 dark:text-white" : "font-medium text-slate-700 dark:text-slate-200"
                                }`}
                              >
                                {pillar.title}
                              </span>
                              {pillar.badge && (
                                <span className="text-[11px] font-medium tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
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
                            className="mr-1.5 w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-[#241D48] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
                          >
                            <ChevronDown className={`w-4 h-4 transition-transform duration-150 ${isExpanded ? "rotate-180" : ""}`} />
                          </button>
                        )}
                      </div>

                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.16, ease: "easeOut" }}
                            className="overflow-hidden"
                          >
                            <div className="ml-5 pl-3 border-l border-slate-200 dark:border-[#31275E] py-1 space-y-0.5">
                              {pillar.subItems.map((sub) => {
                                const isSubActive = isActive && activeSubItemId === sub.id;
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
                                          staffOrLeaderboard: sub.staffOrLeaderboard,
                                          activeQATool: sub.activeQATool,
                                        },
                                        mobileMode
                                      )
                                    }
                                    aria-current={isSubActive ? "location" : undefined}
                                    className={`w-full flex items-center gap-2.5 px-3 min-h-[42px] rounded-xl text-left cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] ${
                                      isSubActive
                                        ? "bg-slate-100 dark:bg-[#1B1536] text-slate-900 dark:text-white font-medium"
                                        : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#1B1536]/70 hover:text-slate-900 dark:hover:text-slate-100"
                                    }`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        isSubActive ? "bg-[#7045D8] dark:bg-[#A78BFA]" : "bg-slate-300 dark:bg-slate-600"
                                      }`}
                                    />
                                    <span className="text-[13px] truncate flex-1">{sub.label}</span>
                                    {sub.isLive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-label="Live" />}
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
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen bg-white dark:bg-[#130E26] border-r border-slate-200 dark:border-[#31275E] transition-[width] duration-200 ease-out z-30 ${
          isDesktopCollapsed ? "w-[76px]" : "w-[280px]"
        }`}
        aria-label="Admin Desktop Sidebar"
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-[#31275E] shrink-0">
          {!isDesktopCollapsed ? (
            <div className="min-w-0">
              <p className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">Disha Admin</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate capitalize">{roleLabel}</p>
            </div>
          ) : (
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#1B1536] text-slate-700 dark:text-slate-200 flex items-center justify-center font-semibold text-sm mx-auto">
              D
            </div>
          )}

          {!isDesktopCollapsed && (
            <button
              type="button"
              onClick={onToggleDesktopCollapse}
              className="w-9 h-9 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1B1536] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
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
              className="w-full h-10 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1B1536] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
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
                className="w-full h-10 pl-9 pr-9 rounded-xl bg-slate-50 dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#7045D8]/25 focus:border-[#7045D8]"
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

        <div className="p-3 border-t border-slate-200 dark:border-[#31275E] space-y-1 shrink-0">
          {onExitAdmin && (
            <button
              type="button"
              onClick={onExitAdmin}
              title="Return to Student App"
              className={`w-full flex items-center gap-3 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B1536] hover:text-slate-900 dark:hover:text-white text-sm font-medium transition-colors cursor-pointer min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] ${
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
            className={`w-full flex items-center gap-3 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 text-sm font-medium transition-colors cursor-pointer min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] ${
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
              className="relative w-[86vw] max-w-[340px] h-full bg-white dark:bg-[#130E26] border-r border-slate-200 dark:border-[#31275E] shadow-xl flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
            >
              <div className="px-4 pt-4 pb-3 border-b border-slate-200 dark:border-[#31275E] shrink-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-[#7045D8] text-white flex items-center justify-center font-semibold text-base shrink-0">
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
                    className="w-10 h-10 -mr-1 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1B1536] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
                    aria-label="Close navigation menu"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <p className="mt-3 text-[11px] font-medium text-slate-500 dark:text-slate-400 capitalize">{roleLabel}</p>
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
                    className="w-full h-11 pl-9 pr-9 rounded-xl bg-slate-50 dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#7045D8]/25 focus:border-[#7045D8]"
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

              <div className="p-3 border-t border-slate-200 dark:border-[#31275E] space-y-2 shrink-0 bg-white dark:bg-[#130E26]">
                {onExitAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMobile();
                      onExitAdmin();
                    }}
                    className="w-full flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-[#1B1536] text-slate-800 dark:text-slate-100 text-sm font-medium cursor-pointer active:scale-[0.99] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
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
                  className="w-full flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-xl text-rose-600 dark:text-rose-400 text-sm font-medium hover:bg-rose-50 dark:hover:bg-rose-950/20 cursor-pointer active:scale-[0.99] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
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
