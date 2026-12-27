// @vitest-environment jsdom
// Minimalist 8-pillar Admin Panel shell assertions:
// - Comms pillar unifies Articles, Banners, Notifications, and Inbox
// - Doubts Desk lives under Content Hub alongside Health Auditor
// - No Current Affairs tab, no EditorialTabsNav, no dead App Control pages
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";

describe("Minimalist AdminTab shell (Comms & Content Hub)", () => {
  const adminTabSrc = readFileSync(
    resolve(process.cwd(), "src/components/AdminTab.tsx"),
    "utf8"
  );

  it("uses unified AdminSegmentedControl instead of deleted EditorialTabsNav", () => {
    expect(adminTabSrc).toContain("AdminSegmentedControl");
    expect(adminTabSrc).not.toContain("EditorialTabsNav");
  });

  it("has no Current Affairs tab, render branch or lazy section left", () => {
    expect(adminTabSrc).not.toContain("current_affairs");
    expect(adminTabSrc).not.toContain("AdminCurrentAffairsSection");
  });

  it("unifies Banners, Notifications and Inbox under the comms pillar without removed Articles tab", () => {
    expect(adminTabSrc).toContain('activePillar === "comms"');
    expect(adminTabSrc).not.toContain('subTabComms === "articles"');
    expect(adminTabSrc).toContain('subTabComms === "banners"');
    expect(adminTabSrc).toContain('subTabComms === "notifications"');
    expect(adminTabSrc).toContain('subTabComms === "inbox"');
    expect(adminTabSrc).toContain("AdminNotificationsPage");
    expect(adminTabSrc).not.toContain("AdminNotificationBroadcastSection");
    expect(adminTabSrc).not.toContain("SmartNotificationHub");
  });

  it("removes dead App Control pages and redundant ExportDataWidget", () => {
    expect(adminTabSrc).not.toContain("NotificationCorePage");
    expect(adminTabSrc).not.toContain("HomeNavControlPage");
    expect(adminTabSrc).not.toContain("LimitsAdsControlPage");
    expect(adminTabSrc).not.toContain("ExportDataWidget");
  });
});
