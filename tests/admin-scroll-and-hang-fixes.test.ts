// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach } from "vitest";
import {
  acquireBodyScrollLock,
  getActiveBodyScrollLockCount,
  repairLeakedBodyScrollLock,
  resetBodyScrollLockForTests,
} from "../src/utils/bodyScrollLock";

const root = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

describe("Admin Panel scroll lock, hanging & lag regression fixes", () => {
  beforeEach(() => {
    resetBodyScrollLockForTests();
  });

  describe("ref-counted bodyScrollLock", () => {
    it("keeps body locked when overlapping overlays close out of order", () => {
      document.body.style.overflow = "auto";
      const releaseA = acquireBodyScrollLock();
      expect(document.body.style.overflow).toBe("hidden");
      expect(getActiveBodyScrollLockCount()).toBe(1);

      const releaseB = acquireBodyScrollLock();
      expect(document.body.style.overflow).toBe("hidden");
      expect(getActiveBodyScrollLockCount()).toBe(2);

      // Out-of-order release: A closes while B is still open
      releaseA();
      expect(document.body.style.overflow).toBe("hidden");
      expect(getActiveBodyScrollLockCount()).toBe(1);

      // Double-release of A must be a no-op
      releaseA();
      expect(document.body.style.overflow).toBe("hidden");
      expect(getActiveBodyScrollLockCount()).toBe(1);

      // Now B closes — original overflow is restored cleanly
      releaseB();
      expect(document.body.style.overflow).toBe("auto");
      expect(getActiveBodyScrollLockCount()).toBe(0);
    });

    it("repairs leaked hidden overflow when no active locks remain", () => {
      document.body.style.overflow = "hidden";
      repairLeakedBodyScrollLock();
      expect(document.body.style.overflow).toBe("");
    });

    it("does not clear hidden overflow while an active lock exists", () => {
      const release = acquireBodyScrollLock();
      repairLeakedBodyScrollLock();
      expect(document.body.style.overflow).toBe("hidden");
      release();
      expect(document.body.style.overflow).toBe("");
    });
  });

  describe("source guards for Admin Panel scroll, motion, and sync loop", () => {
    it("ensures AdminTab uses a fixed-height flex scroll shell with min-h-0 and touch scroll", () => {
      const src = read("src/components/AdminTab.tsx");
      expect(src).toContain("admin-studio h-dvh min-h-0 overflow-hidden flex");
      expect(src).toContain("flex-1 min-w-0 min-h-0 flex flex-col bg-[#FAF9F7]");
      expect(src).toContain("flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y");
      expect(src).toContain("scrollContainerRef.current.scrollTop = 0");
      expect(src).toContain("repairLeakedBodyScrollLock()");
      expect(src).not.toContain("layoutId=");
    });

    it("throttles AdminTab pending-sync IDB scans with cooldown and echo suppression", () => {
      const src = read("src/components/AdminTab.tsx");
      expect(src).toContain("FLUSH_COOLDOWN_MS = 30_000");
      expect(src).toContain("if (res.attempted > 0)");
      expect(src).toContain("ignoreStoreEchoUntilMs");
      expect(src).toContain("cacheTtlMs:");
    });

    it("removes layoutId projection thrashing from AdminSegmentedControl", () => {
      const src = read("src/components/admin/AdminSegmentedControl.tsx");
      expect(src).not.toContain("layoutId=");
    });

    it("skips pb-28 and motion transform wrapper when activeTab === 'admin'", () => {
      const src = read("src/components/app/AppTabContent.tsx");
      expect(src).toContain('isAdminTab ? "flex-1 min-h-0 flex flex-col" : "flex-1 pb-28"');
      expect(src).toContain("{isAdminTab ? (");
    });

    it("keeps desktop sidebar and mobile drawer scrolling contained with min-h-0", () => {
      const nav = read("src/components/admin/AdminNavigationMenu.tsx");
      expect(nav).toContain("acquireBodyScrollLock()");
      expect(nav).toContain("flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y");
      expect(nav).toContain("h-full min-h-0 bg-[#FAF9F7]");
    });

    it("coalesces concurrent getPendingCloudSyncCount scans", () => {
      const src = read("src/utils/supabaseSync/bulkAndHealth.ts");
      expect(src).toContain("inFlightPendingCountPromise");
      expect(src).toContain("cacheTtlMs?: number");
    });

    it("centralizes body scroll locking in src/utils/bodyScrollLock.ts", () => {
      const files = [
        "src/components/StudentNavigationDrawer.tsx",
        "src/components/admin/AdminFullPageView.tsx",
        "src/components/admin/AdminModalShell.tsx",
        "src/components/PlayStoreDownloadModal.tsx",
        "src/components/ui/AppModal.tsx",
        "src/components/AppUpdateModal.tsx",
        "src/components/notifications/DirectNotificationAlertModal.tsx",
      ];
      for (const rel of files) {
        const src = read(rel);
        expect(src, `${rel} should use acquireBodyScrollLock`).toContain("acquireBodyScrollLock()");
        expect(src, `${rel} should not mutate document.body.style.overflow`).not.toContain("document.body.style.overflow");
      }
    });
  });
});
