// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { crossTabSync } from "../src/utils/crossTabSync";

const ROOT = path.resolve(import.meta.dirname, "..");

describe("Web App Capabilities, Performance & Security Improvements", () => {
  describe("Cross-Tab Synchronization Manager", () => {
    it("allows subscribing and receiving broadcast events", () => {
      const listener = vi.fn();
      const unsubscribe = crossTabSync.subscribe(listener);

      crossTabSync.simulateIncoming({ type: "THEME_CHANGED", darkMode: true });

      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({ type: "THEME_CHANGED", darkMode: true })
      );

      unsubscribe();
      listener.mockClear();

      crossTabSync.simulateIncoming({ type: "THEME_CHANGED", darkMode: false });
      expect(listener).not.toHaveBeenCalled();
    });

    it("serializes and broadcasts message to localStorage for cross-tab storage event fallback", () => {
      crossTabSync.broadcast({ type: "PROGRESS_UPDATED", timestamp: 123456789 });
      const raw = localStorage.getItem("disha_cross_tab_broadcast_v1");
      expect(raw).toBeDefined();
      const parsed = JSON.parse(raw!);
      expect(parsed.type).toBe("PROGRESS_UPDATED");
      expect(parsed.timestamp).toBe(123456789);
    });
  });

  describe("Web Security Headers in public/_headers", () => {
    it("enforces X-Frame-Options, X-Content-Type-Options, HSTS, and Permissions-Policy", () => {
      const raw = fs.readFileSync(path.join(ROOT, "public/_headers"), "utf8");
      const lines = raw.split("\n");
      const start = lines.findIndex((l) => l.trim() === "/*");
      expect(start).toBeGreaterThanOrEqual(0);

      const headerMap: Record<string, string> = {};
      for (let i = start + 1; i < lines.length; i++) {
        const line = lines[i];
        if (line.trim() === "") break;
        const m = line.match(/^\s+([^:]+):\s+(.*)$/);
        if (m) headerMap[m[1].trim()] = m[2].trim();
      }

      expect(headerMap["X-Frame-Options"]).toBe("SAMEORIGIN");
      expect(headerMap["X-Content-Type-Options"]).toBe("nosniff");
      expect(headerMap["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
      expect(headerMap["Permissions-Policy"]).toContain("camera=()");
      expect(headerMap["Strict-Transport-Security"]).toContain("max-age=63072000");
    });
  });

  describe("Web Print Stylesheet in index.css", () => {
    it("includes @media print rules that hide navbars and optimize readability", () => {
      const css = fs.readFileSync(path.join(ROOT, "src/index.css"), "utf8");
      expect(css).toContain("@media print");
      expect(css).toContain("#bottom-navigation-bar");
      expect(css).toContain("display: none !important");
      expect(css).toContain("page-break-inside: avoid");
    });
  });

  describe("Storage Quota Safeguard in questionsStorage.ts", () => {
    it("does not write individual full question JSON to localStorage", () => {
      const file = fs.readFileSync(path.join(ROOT, "src/utils/questionsStorage.ts"), "utf8");
      // Must not write individual questions into localStorage during updateQuestionInStore
      expect(file).not.toContain("localStorage.setItem(`disha2020_mcq_${updatedQuestion.id}`");
      expect(file).not.toContain("localStorage.setItem(`quizpro_mcq_${updatedQuestion.id}`");
    });
  });

  describe("PWA Install Wiring in StudentNavigationDrawer", () => {
    it("imports usePWAInstall and offers Install Web App action", () => {
      const drawer = fs.readFileSync(path.join(ROOT, "src/components/StudentNavigationDrawer.tsx"), "utf8");
      expect(drawer).toContain("usePWAInstall");
      expect(drawer).toContain("Install Web App");
      expect(drawer).toContain("install()");
    });
  });

  describe("Desktop Keyboard Navigation & Shortcuts Help", () => {
    it("provides KeyboardShortcutsModal component with shortcut definitions", () => {
      const modal = fs.readFileSync(path.join(ROOT, "src/components/KeyboardShortcutsModal.tsx"), "utf8");
      expect(modal).toContain("Keyboard Shortcuts");
      expect(modal).toContain("Ctrl");
      expect(modal).toContain("Esc");
      expect(modal).toContain("Alt");
    });

    it("wires up global ? and Alt+1..5 hotkeys in App.tsx", () => {
      const app = [
        fs.readFileSync(path.join(ROOT, "src/App.tsx"), "utf8"),
        fs.readFileSync(path.join(ROOT, "src/hooks/app/useAppKeyboardAndUrls.ts"), "utf8"),
        fs.readFileSync(path.join(ROOT, "src/components/app/AppModalsLayer.tsx"), "utf8"),
      ].join("\n");
      expect(app).toContain("isKeyboardShortcutsOpen");
      expect(app).toContain("KeyboardShortcutsModal");
      expect(app).toContain("crossTabSync");
      expect(app).toContain("altKey");
    });
  });

  describe("Active Test Session Protection in MCQSessionModal", () => {
    it("registers beforeunload event listener during active test to prevent accidental refresh", () => {
      const modal = fs.readFileSync(path.join(ROOT, "src/components/MCQSessionModal.tsx"), "utf8");
      expect(modal).toContain('window.addEventListener("beforeunload"');
      expect(modal).toContain("Your test session is in progress");
    });
  });

  describe("INP Responsiveness & Zero-Delay Touch Optimizations", () => {
    it("eliminates 300ms tap heuristic via touch-action: manipulation in index.css", () => {
      const css = fs.readFileSync(path.join(ROOT, "src/index.css"), "utf8");
      expect(css).toContain("touch-action: manipulation;");
    });

    it("defers synchronous progress localStorage serialization in ProgressContext and flushes on visibilitychange/pagehide", () => {
      const ctx = fs.readFileSync(path.join(ROOT, "src/context/ProgressContext.tsx"), "utf8");
      expect(ctx).toMatch(/setTimeout\(flushPendingPersist,\s*\d+\)/);
      expect(ctx).toContain("visibilitychange");
      expect(ctx).toContain("pagehide");
    });

    it("wraps primary tab transitions in React.startTransition and defers global search input filtering", () => {
      const bottomNav = fs.readFileSync(path.join(ROOT, "src/components/BottomNav.tsx"), "utf8");
      const searchModal = fs.readFileSync(path.join(ROOT, "src/components/GlobalSearchModal.tsx"), "utf8");
      expect(bottomNav).toContain("React.startTransition");
      expect(searchModal).toContain("React.useDeferredValue(query)");
    });
  });

  describe("CLS Stability & Zero Layout Shift Safeguards", () => {
    it("renders OfflineIndicator as fixed overlay rather than sticky in-flow banner", () => {
      const offline = fs.readFileSync(path.join(ROOT, "src/components/OfflineIndicator.tsx"), "utf8");
      expect(offline).toContain("fixed top-[env(safe-area-inset-top,0px)]");
      expect(offline).not.toContain("sticky top-0");
    });

    it("reserves scrollbar-gutter and image dimensions across HomeTab, RichText, UserAvatar, and NewsPage", () => {
      const css = fs.readFileSync(path.join(ROOT, "src/index.css"), "utf8");
      const home = fs.readFileSync(path.join(ROOT, "src/components/HomeTab.tsx"), "utf8");
      const richText = fs.readFileSync(path.join(ROOT, "src/components/RichText.tsx"), "utf8");
      const avatar = fs.readFileSync(path.join(ROOT, "src/components/ui/UserAvatar.tsx"), "utf8");

      expect(css).toContain("scrollbar-width: none;");
      expect(home.indexOf("<BannerSlides")).toBeLessThan(home.indexOf("<HomeBroadcastBanner"));
      expect(richText).toContain("width={448}");
      expect(avatar).toContain("width={48}");
    });
  });

  describe("Mobile-First 375px Responsive Safeguards", () => {
    it("prevents PWAUpdateToast from overflowing off-screen on 375px mobile viewports", () => {
      const toast = fs.readFileSync(path.join(ROOT, "src/components/PWAUpdateToast.tsx"), "utf8");
      expect(toast).toContain("left-3 right-3 sm:left-auto sm:right-6");
      expect(toast).toContain("bottom-20 md:bottom-6");
    });

    it("keeps LiveTestsTab meta on wrapping one-line rows (no fixed stat grid) and enforces global overflow/wrap safety", () => {
      const liveTests = fs.readFileSync(path.join(ROOT, "src/components/LiveTestsTab.tsx"), "utf8");
      const css = fs.readFileSync(path.join(ROOT, "src/index.css"), "utf8");
      expect(liveTests).not.toContain("grid-cols-2 sm:grid-cols-4");
      expect(liveTests).toContain("tabular-nums");
      expect(css).toContain("overflow-wrap: break-word;");
      expect(css).toContain("overflow-x: hidden;");
    });
  });

  describe("Home UI audit regressions (2026-12-14)", () => {
    const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

    it("banner crossfades without a blank gap and pauses for reduced-motion users", () => {
      const banner = read("src/components/BannerSlides.tsx");
      expect(banner).not.toContain('mode="wait"');
      expect(banner).toContain("h-[148px] sm:h-[152px] bg-disha-purple");
      expect(banner).toContain("useReducedMotion");
      expect(banner).toContain("bannerPaused");
      expect(banner).toContain("stopPropagation");
    });

    it("home cards share one HomeActionCard component with unified icon sizes", () => {
      const home = read("src/components/HomeTab.tsx");
      const usages = home.split("<HomeActionCard").length - 1;
      expect(usages).toBeGreaterThanOrEqual(7);
      expect(home).not.toContain("w-4.5");
      expect(home).not.toContain("size={16}");
      expect(home).not.toContain("size={14}");
    });

    it("guest overview, tap targets and labels stay accessible", () => {
      const home = read("src/components/HomeTab.tsx");
      expect(home).toContain("Sign in karke apni progress save karo");
      expect(home).toContain("min-h-[44px]");
      expect(home).toContain("unread");
      expect(home).not.toMatch(/>\s*DAILY\s*</);
      expect(home).toContain("Daily Practice & Accuracy Score");
    });

    it("student drawer does not render Light/Dark/AMOLED mode switcher buttons", () => {
      const drawer = read("src/components/StudentNavigationDrawer.tsx");
      expect(drawer).not.toContain('aria-label="Theme mode"');
      expect(drawer).not.toContain("AMOLED");
      const app = [
        read("src/App.tsx"),
        read("src/components/app/AppTabContent.tsx"),
        read("src/hooks/app/useAppLifecycleSync.ts"),
      ].join("\n");
      expect(app).toContain("onSetThemeMode={handleSetThemeMode}");
      expect(app).toContain("syncNativeStatusBar");
    });

    it("native status bar sync util targets Light and Dark theme surfaces", () => {
      const util = read("src/utils/statusBarSync.ts");
      expect(util).toContain("#0F0B1F");
      expect(util).toContain("#ECE8F6");
      expect(util).not.toContain("#000000");
      expect(util).toContain("@capacitor/status-bar");
    });

    it("drawer is flat and minimal with no overlapping stats card or rainbow tiles", () => {
      const drawer = read("src/components/StudentNavigationDrawer.tsx");
      expect(drawer).not.toContain("-mt-4");
      expect(drawer).not.toContain("bg-teal");
      expect(drawer).not.toContain("Core Learning");
      // 2026-12-17 drawer slimming (4ec5d5e): the old multi-group menu was
      // intentionally reduced to one flat "Menu" group of secondary items.
      expect(drawer).not.toContain("Compete & Progress");
      expect(drawer).toContain('label: "Menu"');
      expect(drawer).toContain('"Test Series"');
      expect(drawer).toContain('"Weekly Leaderboard"');
      expect(drawer).toContain("min-h-0");
      expect(drawer).toContain("Progress save karne ke liye sign in karo");
    });

    it("drawer traps focus, closes on Escape, and respects reduced motion", () => {
      const drawer = read("src/components/StudentNavigationDrawer.tsx");
      expect(drawer).toContain("closeBtnRef");
      expect(drawer).toContain('"Escape"');
      expect(drawer).toContain("useReducedMotion");
    });

    it("profile and drawer do not repeat each other's navigation", () => {
      const drawer = read("src/components/StudentNavigationDrawer.tsx");
      const profile = read("src/components/ProfileTab.tsx");
      // BottomNav owns Home/Subjects/Tests/Profile — drawer keeps secondary destinations only.
      expect(drawer).not.toContain('"Dashboard"');
      expect(drawer).not.toContain("My Profile");
      expect(drawer).not.toContain("Subjects & Syllabus");
      // User explicitly requested Sign Out in the mobile drawer footer as well as Profile.
      expect(drawer).toContain("Sign Out");
      // Profile keeps account actions and core legal pages, not menu shortcuts.
      expect(profile).not.toContain("Quick access");
      expect(profile).not.toContain("Administrator Portal");
      expect(profile).not.toMatch(/>\s*About Us\s*</);
      expect(profile).toContain("Sign Out");
      expect(profile).toContain("Privacy Policy");
    });

    it("mistake bank has no flood CTA cards and uses a sticky segmented tablist", () => {
      const wrong = read("src/components/WrongTab.tsx");
      expect(wrong).not.toContain("SAVED MCQS");
      expect(wrong).not.toContain("PRIORITY REVISION");
      expect(wrong).toContain('role="tablist"');
      expect(wrong).toContain('aria-label="Mistake Bank views"');
      expect(wrong).toContain("Galtiyaan aur saved questions");
    });

    it("mistake bank question cards are flat with 44px actions", () => {
      const wrong = read("src/components/WrongTab.tsx");
      expect(wrong).not.toContain('text-[#946B1E]');
      expect(wrong).not.toContain("No Bookmarked Questions Yet");
      expect(wrong).toContain("No bookmarked questions yet");
      expect(wrong).toContain('size="md"');
      expect(wrong).toContain("aria-selected={isActive}");
    });
  });
});
