// @vitest-environment jsdom
import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { supabase } from "../src/lib/supabase";
import type { UserQuestionsStore } from "../src/types";
import {
  isUserAdmin,
  loadUserProfile,
  saveUserProfile,
  clearUserProfile,
} from "../src/utils/userProfileStorage";
import {
  getLocalBanners,
  saveBanner,
  deleteBanner,
  getDeletedBannerIds,
  clearDeletedBannerIds,
  normalizeBanner,
} from "../src/utils/bannerStorage";
import {
  loadNotifications,
  saveNotifications,
  loadNotificationSettings,
  saveNotificationSettings,
  defaultNotificationSettings,
} from "../src/utils/notificationsStorage";
import { generateSlug } from "../src/utils/seoHelper";
import fs from "node:fs";
import path from "node:path";

beforeEach(() => {
  localStorage.clear();
  clearUserProfile();
});

afterEach(() => {
  localStorage.clear();
});

describe("Admin Panel — Content, SEO & Wiring", () => {
  describe("1. Banners", () => {
    let bannerFromSpy: ReturnType<typeof vi.spyOn> | null = null;

    beforeEach(() => {
      bannerFromSpy = vi.spyOn(supabase, "from").mockImplementation((() => ({
        upsert: async () => ({ error: null }),
        delete: () => ({
          eq: async () => ({ error: null }),
        }),
      })) as any);
    });

    afterEach(() => {
      bannerFromSpy?.mockRestore();
      bannerFromSpy = null;
    });

    it("ADM-BAN-01 saveBanner creates with defaults and lists", async () => {
      const id = await saveBanner({ title: "Audit Banner", subtitle: "sub" } as any);
      expect(id).toBeTruthy();
      const list = getLocalBanners();
      expect(list.some((b) => b.id === id)).toBe(true);
      const b = list.find((x) => x.id === id)!;
      expect(b.isActive).toBe(true);
      expect(typeof b.order).toBe("number");
    });

    it("ADM-BAN-02 saveBanner updates existing banner preserving createdAt", async () => {
      const id = await saveBanner({ title: "Original" } as any);
      const original = getLocalBanners().find((b) => b.id === id)!;
      await saveBanner({ id, title: "Updated" } as any);
      const updated = getLocalBanners().find((b) => b.id === id)!;
      expect(updated.title).toBe("Updated");
      expect(updated.createdAt).toBe(original.createdAt);
    });

    it("ADM-BAN-03 deleteBanner removes and records tombstone", async () => {
      const id = await saveBanner({ title: "ToDelete" } as any);
      await deleteBanner(id);
      expect(getLocalBanners().some((b) => b.id === id)).toBe(false);
      expect(getDeletedBannerIds()).toContain(id);
    });

    it("ADM-BAN-04 clearDeletedBannerIds clears tombstones", () => {
      clearDeletedBannerIds();
      expect(getDeletedBannerIds()).toHaveLength(0);
    });

    it("ADM-BAN-05 normalizeBanner upgrades legacy records", () => {
      const legacy = { id: "legacy", priority: 7, actionData: "dashboard", isActive: undefined } as any;
      const n = normalizeBanner(legacy, 2);
      expect(n.order).toBe(7);
      expect(n.actionTab).toBe("dashboard");
      expect(n.isActive).toBe(true);
    });

    it("ADM-BAN-06 toggle active via saveBanner", async () => {
      const id = await saveBanner({ title: "Toggle", isActive: true } as any);
      await saveBanner({ id, isActive: false } as any);
      const b = getLocalBanners().find((x) => x.id === id)!;
      expect(b.isActive).toBe(false);
    });
  });

  describe("2. SEO", () => {
    it("ADM-SEO-01 generateSlug normalizes title", () => {
      expect(generateSlug("Rajasthan History: 2024!!")).toBe("rajasthan-history-2024");
    });
  });

  describe("4. Notifications", () => {
    it("ADM-NOTIF-01 loadNotifications defaults to empty", () => {
      expect(loadNotifications()).toEqual([]);
    });

    it("ADM-NOTIF-02 save/load roundtrip", () => {
      const n = [{ id: "n1", title: "T", message: "M", category: "exam", priority: "normal", timestamp: new Date().toISOString(), read: false }] as any;
      saveNotifications(n);
      expect(loadNotifications()).toHaveLength(1);
    });

    it("ADM-NOTIF-03 settings defaults + roundtrip", () => {
      expect(loadNotificationSettings()).toEqual(defaultNotificationSettings);
      saveNotificationSettings({ ...defaultNotificationSettings, studyReminders: false, reminderTime: "09:00" });
      const s = loadNotificationSettings();
      expect(s.studyReminders).toBe(false);
      expect(s.reminderTime).toBe("09:00");
    });
  });

  describe("5. Admin Wiring Audit", () => {
    it("ADM-WIRE-01 every adminSafeLazy module exports its declared symbol", () => {
      const adminDir = path.resolve(process.cwd(), "src/components/admin");
      const src = fs.readFileSync(path.resolve(process.cwd(), "src/components/AdminTab.tsx"), "utf8");
      const re = /adminSafeLazy<any>\(\(\) => import\("\.\/admin\/([^"]+)"\),\s*"([^"]+)"\)/g;
      const matches = [...src.matchAll(re)];
      expect(matches.length).toBeGreaterThan(20);
      for (const m of matches) {
        const file = m[1];
        const symbol = m[2];
        const full = path.join(adminDir, `${file}.tsx`);
        expect(fs.existsSync(full), `missing file ${file}`).toBe(true);
        const content = fs.readFileSync(full, "utf8");
        const hasExport = new RegExp(`export (const|function) ${symbol}\\b`).test(content) ||
          new RegExp(`export \\{[^}]*\\b${symbol}\\b[^}]*\\}`).test(content);
        expect(hasExport, `${file} does not export ${symbol}`).toBe(true);
      }
    });

    it("ADM-WIRE-02 every AdminPillar id has a render branch", () => {
      const src = fs.readFileSync(path.resolve(process.cwd(), "src/components/AdminTab.tsx"), "utf8");
      const pillars = ["dashboard", "academic", "tests", "students", "comms", "revenue", "app_control", "system"];
      for (const id of pillars) {
        expect(src.includes(`activePillar === "${id}"`), `no render branch for ${id}`).toBe(true);
      }
    });

    it("ADM-WIRE-03 AdminTab and AdminErrorBoundary files exist", () => {
      expect(fs.existsSync(path.resolve(process.cwd(), "src/components/AdminTab.tsx"))).toBe(true);
      expect(fs.existsSync(path.resolve(process.cwd(), "src/components/admin/AdminErrorBoundary.tsx"))).toBe(true);
    });
  });
});
