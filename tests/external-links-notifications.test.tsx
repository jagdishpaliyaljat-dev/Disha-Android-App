// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  getNotificationExternalUrl,
  openExternalNotificationLink,
} from "../src/utils/notificationsStorage";
import { mergeBroadcastsIntoUserNotifications } from "../src/utils/broadcastNotificationService";
import { NotificationsPage } from "../src/components/NotificationsPage";
import { HomeBroadcastBanner } from "../src/components/notifications/HomeBroadcastBanner";
import type { AppNotification } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@capacitor/browser", () => ({
  Browser: {
    open: vi.fn(async () => undefined),
  },
}));

describe("openExternalNotificationLink & getNotificationExternalUrl", () => {
  const originalOpen = window.open;
  const originalCap = (window as any).Capacitor;

  beforeEach(() => {
    delete (window as any).Capacitor;
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    window.open = originalOpen;
    if (originalCap === undefined) {
      delete (window as any).Capacitor;
    } else {
      (window as any).Capacitor = originalCap;
    }
  });

  it("extracts external URLs even when actionType is omitted or legacy actionData.tab holds a URL", () => {
    expect(
      getNotificationExternalUrl({
        actionType: "open_link",
        actionData: { url: "https://t.me/dishapyq20" },
      })
    ).toBe("https://t.me/dishapyq20");

    expect(
      getNotificationExternalUrl({
        actionType: "none",
        actionData: { url: "t.me/dishapyq20" },
      })
    ).toBe("https://t.me/dishapyq20");

    expect(
      getNotificationExternalUrl({
        actionType: "open_tab",
        actionData: { tab: "https://t.me/dishapyq20" } as any,
      })
    ).toBe("https://t.me/dishapyq20");

    expect(
      getNotificationExternalUrl({
        actionType: "open_link",
        actionData: { url: "javascript:alert(1)" },
      })
    ).toBeNull();
  });

  it("opens Telegram links via _system on Capacitor Android without double-opening Browser.open", async () => {
    (window as any).Capacitor = { isNativePlatform: () => true };
    const openSpy = vi.fn(() => null);
    window.open = openSpy;
    const { Browser } = await import("@capacitor/browser");

    expect(openExternalNotificationLink("t.me/dishapyq20")).toBe(true);
    expect(openSpy).toHaveBeenCalledWith(
      "https://t.me/dishapyq20",
      "_system",
      "noopener,noreferrer"
    );
    expect(Browser.open).not.toHaveBeenCalled();

    expect(openExternalNotificationLink("javascript:alert(1)")).toBe(false);
    expect(openSpy).toHaveBeenCalledTimes(1);
  });

  it("promotes broadcasts with a valid actionUrl to open_link even when actionType is none", () => {
    const res = mergeBroadcastsIntoUserNotifications([], [
      {
        id: "bcast_tg_1",
        title: "Join Telegram",
        hindiTitle: "Telegram जुड़ें",
        message: "Daily quizzes",
        hindiMessage: "दैनिक प्रश्न",
        category: "general",
        priority: "normal",
        targetExam: "all",
        actionType: "none",
        actionUrl: "t.me/dishapyq20",
        createdAt: new Date().toISOString(),
        isActive: true,
      },
    ]);
    expect(res.newCount).toBe(1);
    expect(res.updatedNotifications[0].actionType).toBe("open_link");
    expect(res.updatedNotifications[0].actionData?.url).toBe("https://t.me/dishapyq20");
  });
});

describe("NotificationsPage & HomeBroadcastBanner external URL clicks", () => {
  let container: HTMLDivElement;
  let root: Root;
  const originalOpen = window.open;

  beforeEach(() => {
    delete (window as any).Capacitor;
    localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    window.open = originalOpen;
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("opens Telegram externally from NotificationsPage without calling onNavigateTab", async () => {
    const openSpy = vi.fn(() => null);
    window.open = openSpy;
    const onNavigateTab = vi.fn();
    const onOpenTarget = vi.fn();
    const notif: AppNotification = {
      id: "bcast_tg_page",
      title: "DISHA PYQ – Telegram Group",
      hindiTitle: "DISHA PYQ – Telegram Group",
      message: "Join now",
      hindiMessage: "Join now",
      category: "study",
      priority: "normal",
      timestamp: new Date().toISOString(),
      read: false,
      actionType: "open_link",
      actionData: { url: "https://t.me/dishapyq20" },
    };

    await act(async () => {
      root.render(
        <NotificationsPage
          notifications={[notif]}
          onUpdateNotifications={vi.fn()}
          onBack={vi.fn()}
          onNavigateTab={onNavigateTab}
          onOpenTarget={onOpenTarget}
        />
      );
    });

    const linkBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      (b.textContent || "").includes("Open Link")
    );
    expect(linkBtn).toBeTruthy();

    await act(async () => {
      linkBtn!.click();
    });

    expect(openSpy).toHaveBeenCalledWith(
      "https://t.me/dishapyq20",
      "_blank",
      "noopener,noreferrer"
    );
    expect(onNavigateTab).not.toHaveBeenCalled();
    expect(onOpenTarget).not.toHaveBeenCalled();
  });

  it("opens Telegram externally from HomeBroadcastBanner without calling onNavigateTab", async () => {
    const openSpy = vi.fn(() => null);
    window.open = openSpy;
    const onNavigateTab = vi.fn();
    const onOpenNotifications = vi.fn();
    const notif: AppNotification = {
      id: "bcast_tg_home",
      title: "Join Telegram",
      hindiTitle: "Join Telegram",
      message: "Tap to join",
      hindiMessage: "Tap to join",
      category: "study",
      priority: "normal",
      timestamp: new Date().toISOString(),
      read: false,
      actionType: "open_link",
      actionData: { url: "https://t.me/dishapyq20" },
    };

    await act(async () => {
      root.render(
        <HomeBroadcastBanner
          notifications={[notif]}
          onNavigateTab={onNavigateTab}
          onOpenNotifications={onOpenNotifications}
        />
      );
    });

    const bannerBtn = container.querySelector("button") as HTMLButtonElement;
    await act(async () => {
      bannerBtn.click();
    });

    expect(openSpy).toHaveBeenCalledWith(
      "https://t.me/dishapyq20",
      "_blank",
      "noopener,noreferrer"
    );
    expect(onNavigateTab).not.toHaveBeenCalled();
    expect(onOpenNotifications).not.toHaveBeenCalled();
  });
});

describe("sw-push-handler.js external URL click handling", () => {
  it("opens external https URLs via clients.openWindow instead of redirecting to /", async () => {
    const swSrc = readFileSync(
      path.resolve(__dirname, "../public/sw-push-handler.js"),
      "utf8"
    );
    const listeners: Record<string, (e: any) => void> = {};
    const openWindow = vi.fn(async () => undefined);
    const matchAll = vi.fn(async () => []);
    const selfMock = {
      location: { origin: "https://dishapyq.online" },
      addEventListener: (name: string, fn: (e: any) => void) => {
        listeners[name] = fn;
      },
      clients: { openWindow, matchAll },
      registration: { showNotification: vi.fn(async () => undefined) },
    };

    new Function("self", swSrc)(selfMock);

    const waitPromises: Promise<any>[] = [];
    listeners.notificationclick({
      action: "",
      notification: {
        close: vi.fn(),
        data: { url: "https://t.me/dishapyq20" },
      },
      waitUntil: (p: Promise<any>) => waitPromises.push(p),
    });
    await Promise.all(waitPromises);
    expect(openWindow).toHaveBeenCalledWith("https://t.me/dishapyq20");
    expect(matchAll).not.toHaveBeenCalled();

    openWindow.mockClear();
    const waitInternal: Promise<any>[] = [];
    listeners.notificationclick({
      action: "",
      notification: {
        close: vi.fn(),
        data: { url: "disha://tab/live_tests" },
      },
      waitUntil: (p: Promise<any>) => waitInternal.push(p),
    });
    await Promise.all(waitInternal);
    expect(openWindow).toHaveBeenCalledWith("/live-tests");
  });
});
