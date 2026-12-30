import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronLeft,
  ChevronRight,
  Home,
  LogOut,
  X,
  type LucideIcon,
} from "lucide-react";
import type { AdminPillar } from "../AdminTab";
import type { UserProfile } from "../../types";
import type { AdminThemeMode } from "./AdminThemeToggle";
import { acquireBodyScrollLock } from "../../utils/bodyScrollLock";

export interface AdminMenuSubItem {
  id: string;
  label: string;
  keywords?: string;
  subTab: string;
  badge?: string;
  isLive?: boolean;
  featureOrConfig?: "ads";
}

export interface AdminMenuPillarItem {
  id: AdminPillar;
  shortTitle: string;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  badge?: string;
  category: "Workspace" | "Operations" | "System";
  subItems: AdminMenuSubItem[];
}

export interface AdminNavigationDestination {
  pillar: AdminPillar;
  subTab?: string;
  featureOrConfig?: "ads";
}

export interface AdminNavigationMenuProps {
  pillars: AdminMenuPillarItem[];
  activePillar: AdminPillar;
  activeSubItemId?: string;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  isDesktopCollapsed: boolean;
  onToggleDesktopCollapse: () => void;
  onSelectDestination: (dest: AdminNavigationDestination) => void;
  userProfile: UserProfile | null;
  staffRole: string;
  isSuperAdmin: boolean;
  /** Optional legacy props preserved for backwards compatibility with callers/tests. */
  isDark?: boolean;
  onToggleTheme?: () => void;
  themeMode?: AdminThemeMode;
  onSetThemeMode?: (mode: AdminThemeMode) => void;
  canSyncCloud?: boolean;
  pendingSyncCount?: number;
  isSyncing?: boolean;
  onSyncClick?: () => void;
  onExitAdmin?: () => void;
  onSignOut: () => void;
}

const MENU_CATEGORIES: ReadonlyArray<AdminMenuPillarItem["category"]> = [
  "Workspace",
  "Operations",
  "System",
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
  React.useEffect(() => {
    if (!isMobileOpen) return;
    const releaseScrollLock = acquireBodyScrollLock();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      releaseScrollLock();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMobileOpen, onCloseMobile]);

  const filteredPillars = pillars;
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
          <p className="as-body-sm text-[#7D7C76]">No match found</p>
        </div>
      );
    }

    return (
      <div className={compactMode ? "space-y-2" : "space-y-6"}>
        {MENU_CATEGORIES.map((category) => {
          const items = filteredPillars.filter((p) => p.category === category);
          if (items.length === 0) return null;

          return (
            <section key={category} className="space-y-1.5">
              {!compactMode && (
                <p className="px-3 as-eyebrow text-[#7D7C76]">
                  {category}
                </p>
              )}
              <div className="space-y-1">
                {items.map((pillar) => {
                  const Icon = pillar.icon;
                  const isActive = activePillar === pillar.id;

                  return (
                    <div key={pillar.id}>
                      <div
                        className={`flex items-center rounded-full transition-colors ${
 isActive ? "bg-[#111110]" : "hover:bg-[#F1EFEA]"
 }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelect({ pillar: pillar.id }, mobileMode)}
                          title={compactMode ? pillar.title : undefined}
                          aria-current={isActive ? "page" : undefined}
                          className={`flex-1 min-w-0 flex items-center gap-3 text-left rounded-full cursor-pointer admin-focus ${
 compactMode ? "justify-center h-11 px-0" : "px-3.5 min-h-[44px] py-2"
 }`}
                        >
                          <Icon
                            className={`w-[18px] h-[18px] shrink-0 ${
 isActive ? "text-[#FFFFFF]" : "text-[#7D7C76]"
 }`}
                            strokeWidth={isActive ? 2 : 1.7}
                          />
                          {!compactMode && (
                            <>
                              <span
                                className={`flex-1 truncate text-[14px] tracking-[-0.01em] ${
 isActive ? "font-semibold text-[#FFFFFF]" : "font-medium text-[#4A4A46]"
 }`}
                              >
                                {pillar.title}
                              </span>
                              {pillar.badge && (
                                <span
                                  className={`text-[11px] font-medium tabular-nums shrink-0 px-2 py-0.5 rounded-full ${
 isActive
 ? "bg-[#FFFFFF]/15 text-[#FFFFFF]"
 : "bg-[#F1EFEA] text-[#7D7C76]"
 }`}
                                >
                                  {pillar.badge}
                                </span>
                              )}
                            </>
                          )}
                        </button>
                      </div>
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
        className={`hidden lg:flex flex-col shrink-0 h-full min-h-0 bg-[#FAF9F7] border-r-[0.75px] border-[#E8E5DF] transition-[width] duration-200 ease-out z-30 ${
 isDesktopCollapsed ? "w-[76px]" : "w-[272px]"
 }`}
        aria-label="Admin Desktop Sidebar"
      >
        <div className="h-16 px-5 flex items-center justify-between border-b-[0.75px] border-[#E8E5DF] shrink-0">
          {!isDesktopCollapsed ? (
            <div className="min-w-0">
              <p className="as-headline-sm text-[#111110] truncate leading-tight">Disha Studio</p>
              <p className="as-eyebrow text-[#7D7C76] truncate mt-0.5">{roleLabel}</p>
            </div>
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#111110] text-[#FFFFFF] flex items-center justify-center as-headline-sm mx-auto">
              D
            </div>
          )}

          {!isDesktopCollapsed && (
            <button
              type="button"
              onClick={onToggleDesktopCollapse}
              className="w-8 h-8 rounded-full text-[#7D7C76] hover:text-[#111110] hover:bg-[#F1EFEA] flex items-center justify-center cursor-pointer admin-focus transition-colors"
              title="Collapse Menu"
              aria-label="Collapse Menu"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {isDesktopCollapsed && (
          <div className="px-3 pt-3">
            <button
              type="button"
              onClick={onToggleDesktopCollapse}
              className="w-full h-10 rounded-full text-[#7D7C76] hover:text-[#111110] hover:bg-[#F1EFEA] flex items-center justify-center cursor-pointer admin-focus transition-colors"
              title="Expand Menu"
              aria-label="Expand Menu"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        )}

        <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-3 py-5 admin-scroll" aria-label="Admin Navigation">
          {renderNav(isDesktopCollapsed, false)}
        </nav>

        <div className="p-3 border-t-[0.75px] border-[#E8E5DF] space-y-1 shrink-0">
          {onExitAdmin && (
            <button
              type="button"
              onClick={onExitAdmin}
              title="Return to Student App"
              className={`w-full flex items-center gap-3 rounded-full text-[#4A4A46] hover:bg-[#F1EFEA] hover:text-[#111110] text-[13.5px] font-medium transition-colors cursor-pointer min-h-[42px] admin-focus ${
 isDesktopCollapsed ? "justify-center px-0" : "px-3.5"
 }`}
            >
              <Home className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              {!isDesktopCollapsed && <span>Student App</span>}
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            title="Sign Out"
            className={`w-full flex items-center gap-3 rounded-full text-[#B8422B] hover:bg-[#FCEEEB] text-[13.5px] font-medium transition-colors cursor-pointer min-h-[42px] admin-focus ${
 isDesktopCollapsed ? "justify-center px-0" : "px-3.5"
 }`}
          >
            <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} />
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
              className="fixed inset-0 bg-[#111110]/25 md:backdrop-blur-xs"
              onClick={onCloseMobile}
              aria-label="Close navigation menu backdrop"
              tabIndex={-1}
            />

            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 320 }}
              className="relative w-[86vw] max-w-[330px] h-full min-h-0 bg-[#FAF9F7] border-r-[0.75px] border-[#E8E5DF] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
            >
              <div className="px-5 pt-5 pb-4 border-b-[0.75px] border-[#E8E5DF] shrink-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#111110] text-[#FFFFFF] flex items-center justify-center as-headline-sm shrink-0">
                      {adminInitial}
                    </div>
                    <div className="min-w-0">
                      <p className="as-title-md text-[#111110] truncate">{adminName}</p>
                      <p className="as-body-sm text-[#7D7C76] truncate">{adminEmail}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onCloseMobile}
                    className="w-9 h-9 -mr-1 rounded-full bg-[#F1EFEA] flex items-center justify-center text-[#4A4A46] hover:text-[#111110] hover:bg-[#E8E5DF] cursor-pointer admin-focus shrink-0"
                    aria-label="Close navigation menu"
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
                <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF2EF] text-[#093E30]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#1F8A68]" aria-hidden="true" />
                  <span className="as-eyebrow text-[#093E30]">{roleLabel}</span>
                </div>
              </div>

              <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-3 py-4 admin-scroll" aria-label="Mobile Admin Navigation">
                {renderNav(false, true)}
              </nav>

              <div className="p-4 border-t-[0.75px] border-[#E8E5DF] space-y-2 shrink-0 bg-[#FAF9F7]">
                {onExitAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMobile();
                      onExitAdmin();
                    }}
                    className="w-full flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full as-btn-secondary as-label-lg cursor-pointer active:scale-[0.99] admin-focus"
                  >
                    <Home className="w-4 h-4" strokeWidth={1.75} />
                    <span>Student App</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onSignOut();
                  }}
                  className="w-full flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full bg-[#FCEEEB] text-[#B8422B] as-label-lg hover:bg-[#F8DFDA] cursor-pointer active:scale-[0.99] transition-colors admin-focus"
                >
                  <LogOut className="w-4 h-4" strokeWidth={1.75} />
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
