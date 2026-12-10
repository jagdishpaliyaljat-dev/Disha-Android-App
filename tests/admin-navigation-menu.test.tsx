// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { LayoutDashboard, BookOpen, Settings } from "lucide-react";
import {
  AdminNavigationMenu,
  filterAdminMenuPillars,
  type AdminMenuPillarItem,
} from "../src/components/admin/AdminNavigationMenu";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const samplePillars: AdminMenuPillarItem[] = [
  {
    id: "dashboard",
    shortTitle: "Overview",
    title: "Dashboard",
    subtitle: "Live KPIs",
    icon: LayoutDashboard,
    category: "Workspace",
    subItems: [
      { id: "dashboard:overview", label: "Overview", keywords: "kpi home", subTab: "overview" },
      { id: "dashboard:analytics", label: "Analytics", keywords: "charts", subTab: "analytics" },
    ],
  },
  {
    id: "academic",
    shortTitle: "Academic",
    title: "Academic Hub",
    subtitle: "Syllabus & MCQs",
    icon: BookOpen,
    badge: "120",
    category: "Workspace",
    subItems: [
      { id: "academic:syllabus", label: "Syllabus Tree", keywords: "chapters", subTab: "syllabus" },
      { id: "academic:questions", label: "Question Bank", keywords: "mcq", subTab: "questions" },
    ],
  },
  {
    id: "system",
    shortTitle: "System",
    title: "Cloud & System",
    subtitle: "Settings & Staff",
    icon: Settings,
    category: "AI & System",
    subItems: [
      {
        id: "system:features:ads",
        label: "AdMob Ads",
        keywords: "google ads monetization",
        subTab: "features",
        featureOrConfig: "ads",
      },
      { id: "system:backups", label: "Backup & Export", keywords: "json", subTab: "backups" },
    ],
  },
];

describe("AdminNavigationMenu", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("filterAdminMenuPillars matches sub-item labels and keywords accurately", () => {
    const adsMatch = filterAdminMenuPillars(samplePillars, "admob");
    expect(adsMatch).toHaveLength(1);
    expect(adsMatch[0].id).toBe("system");
    expect(adsMatch[0].subItems.map((s) => s.id)).toEqual(["system:features:ads"]);

    const all = filterAdminMenuPillars(samplePillars, "   ");
    expect(all).toHaveLength(3);

    const none = filterAdminMenuPillars(samplePillars, "nonexistent_xyz");
    expect(none).toHaveLength(0);
  });

  it("renders grouped pillars and navigates from main menu items (no sub-buttons)", async () => {
    const onSelectDestination = vi.fn();
    const onCloseMobile = vi.fn();

    await act(async () => {
      root.render(
        <AdminNavigationMenu
          pillars={samplePillars}
          activePillar="dashboard"
          activeSubItemId="dashboard:overview"
          isMobileOpen={true}
          onCloseMobile={onCloseMobile}
          isDesktopCollapsed={false}
          onToggleDesktopCollapse={vi.fn()}
          onSelectDestination={onSelectDestination}
          userProfile={{ id: "a1", name: "Admin User", email: "admin@example.com", role: "admin" } as any}
          staffRole="super_admin"
          isSuperAdmin={true}
          isDark={false}
          onToggleTheme={vi.fn()}
          canSyncCloud={true}
          pendingSyncCount={3}
          isSyncing={false}
          onSyncClick={vi.fn()}
          onExitAdmin={vi.fn()}
          onSignOut={vi.fn()}
        />
      );
    });

    // Sub-item expand buttons should not exist in the simplified menu
    expect(container.querySelector('button[aria-label="Expand Cloud & System sections"]')).toBeNull();
    expect(Array.from(container.querySelectorAll("button")).some((btn) => btn.textContent?.includes("AdMob Ads"))).toBe(false);

    const systemBtns = Array.from(container.querySelectorAll("button")).filter((btn) =>
      btn.textContent?.includes("Cloud & System")
    ) as HTMLButtonElement[];
    expect(systemBtns.length).toBeGreaterThan(0);
    // Click the mobile drawer instance (last match is inside mobile drawer)
    const systemBtn = systemBtns[systemBtns.length - 1];

    await act(async () => {
      systemBtn.click();
    });

    expect(onSelectDestination).toHaveBeenCalledWith({ pillar: "system" });
    expect(onCloseMobile).toHaveBeenCalled();
  });

  it("closes mobile drawer when Escape key is pressed", async () => {
    const onCloseMobile = vi.fn();

    await act(async () => {
      root.render(
        <AdminNavigationMenu
          pillars={samplePillars}
          activePillar="dashboard"
          activeSubItemId="dashboard:overview"
          isMobileOpen={true}
          onCloseMobile={onCloseMobile}
          isDesktopCollapsed={false}
          onToggleDesktopCollapse={vi.fn()}
          onSelectDestination={vi.fn()}
          userProfile={null}
          staffRole="admin"
          isSuperAdmin={false}
          isDark={false}
          onToggleTheme={vi.fn()}
          canSyncCloud={false}
          pendingSyncCount={0}
          isSyncing={false}
          onSyncClick={vi.fn()}
          onSignOut={vi.fn()}
        />
      );
    });

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });

    expect(onCloseMobile).toHaveBeenCalledTimes(1);
  });

  it("toggles desktop sidebar collapse state", async () => {
    const onToggleDesktopCollapse = vi.fn();

    await act(async () => {
      root.render(
        <AdminNavigationMenu
          pillars={samplePillars}
          activePillar="dashboard"
          activeSubItemId="dashboard:overview"
          isMobileOpen={false}
          onCloseMobile={vi.fn()}
          isDesktopCollapsed={false}
          onToggleDesktopCollapse={onToggleDesktopCollapse}
          onSelectDestination={vi.fn()}
          userProfile={null}
          staffRole="admin"
          isSuperAdmin={false}
          isDark={false}
          onToggleTheme={vi.fn()}
          canSyncCloud={false}
          pendingSyncCount={0}
          isSyncing={false}
          onSyncClick={vi.fn()}
          onSignOut={vi.fn()}
        />
      );
    });

    const collapseBtn = container.querySelector(
      'button[aria-label="Collapse Menu"]'
    ) as HTMLButtonElement | null;
    expect(collapseBtn).not.toBeNull();

    await act(async () => {
      collapseBtn!.click();
    });

    expect(onToggleDesktopCollapse).toHaveBeenCalledTimes(1);
  });
});
