import { describe, it, expect } from "vitest";
import { summarizePresenceState } from "../src/utils/presenceService";

function presence(overrides: Record<string, any>) {
  return {
    visitorId: "visitor",
    device: "mobile",
    page: "Home",
    onlineAt: new Date().toISOString(),
    isLoggedIn: true,
    ...overrides,
  };
}

describe("Live Student Pulse presence counting", () => {
  it("shows 0 when nobody is online (no fake minimum of 1)", () => {
    const summary = summarizePresenceState({});
    expect(summary.onlineCount).toBe(0);
    expect(summary.mobileCount).toBe(0);
    expect(summary.desktopCount).toBe(0);
    expect(summary.pageBreakdown).toEqual({});
    expect(summary.activeUsers).toEqual([]);
  });

  it("excludes guests and admins from Live Students", () => {
    const summary = summarizePresenceState({
      guest: [presence({ visitorId: "guest", isLoggedIn: false })],
      admin: [presence({ visitorId: "admin", isAdmin: true })],
      adminGuest: [presence({ visitorId: "adminGuest", isLoggedIn: false, isAdmin: true })],
    });

    expect(summary.onlineCount).toBe(0);
    expect(summary.activeUsers).toEqual([]);
  });

  it("counts only authenticated non-admin students across devices and pages", () => {
    const summary = summarizePresenceState({
      s1: [presence({ visitorId: "s1", device: "mobile", page: "Home" })],
      s2: [presence({ visitorId: "s2", device: "desktop", page: "PYQ (Exam Wise)" })],
      s3: [presence({ visitorId: "s3", device: "mobile", page: "Home" })],
      admin: [presence({ visitorId: "admin", isAdmin: true, page: "Admin" })],
      guest: [presence({ visitorId: "guest", isLoggedIn: false })],
    });

    expect(summary.onlineCount).toBe(3);
    expect(summary.mobileCount).toBe(2);
    expect(summary.desktopCount).toBe(1);
    expect(summary.pageBreakdown).toEqual({
      Home: 2,
      "PYQ (Exam Wise)": 1,
    });
    expect(summary.activeUsers.map((user) => user.visitorId).sort()).toEqual([
      "s1",
      "s2",
      "s3",
    ]);
  });

  it("picks the student entry when a presence key also has a guest entry", () => {
    const summary = summarizePresenceState({
      shared: [
        presence({ visitorId: "shared", isLoggedIn: false, page: "Guest Home" }),
        presence({ visitorId: "shared", isLoggedIn: true, page: "Home" }),
      ],
    });

    expect(summary.onlineCount).toBe(1);
    expect(summary.pageBreakdown).toEqual({ Home: 1 });
  });

  it("deduplicates multiple tabs for the same userId and distinguishes app vs web", () => {
    const summary = summarizePresenceState({
      tab1: [presence({ visitorId: "v1", userId: "stu-1", device: "mobile", platform: "web", page: "Home" })],
      tab2: [presence({ visitorId: "v2", userId: "stu-1", device: "mobile", platform: "web", page: "PYQ (Exam Wise)" })],
      appUser: [presence({ visitorId: "v3", userId: "stu-2", device: "mobile", platform: "app", page: "Test Series" })],
    });

    expect(summary.onlineCount).toBe(2);
    expect(summary.appCount).toBe(1);
    expect(summary.webCount).toBe(1);
  });
});
