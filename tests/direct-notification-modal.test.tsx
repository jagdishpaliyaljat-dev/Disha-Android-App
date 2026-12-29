// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { DirectNotificationAlertModal } from "../src/components/notifications/DirectNotificationAlertModal";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({
  markRead: vi.fn(async (_id: string) => true),
  openLink: vi.fn(async (_url?: string | null) => true),
}));

vi.mock("../src/utils/directNotificationService", () => ({
  markDirectNotificationAsRead: (id: string) => mocks.markRead(id),
}));
vi.mock("../src/utils/notificationsStorage", () => ({
  openExternalNotificationLink: (url?: string | null) => mocks.openLink(url),
}));

function makeNotification(overrides: Record<string, any> = {}): any {
  return {
    id: "direct_notif_modal_1",
    title: "Live Test Alert",
    hindiTitle: "Live Test Alert",
    message: "राज्य स्तरीय मॉक टेस्ट लाइव है।",
    hindiMessage: "राज्य स्तरीय मॉक टेस्ट लाइव है।",
    category: "study",
    priority: "normal",
    timestamp: new Date().toISOString(),
    read: false,
    actionType: "none",
    ...overrides,
  };
}

let container: HTMLDivElement;
let root: ReactDOM.Root;

function renderModal(notification: any) {
  const onDismiss = vi.fn();
  const onMarkAsRead = vi.fn();
  const onNavigateTab = vi.fn();
  act(() => {
    root.render(
      <DirectNotificationAlertModal
        notification={notification}
        onDismiss={onDismiss}
        onMarkAsRead={onMarkAsRead}
        onNavigateTab={onNavigateTab}
      />
    );
  });
  return { onDismiss, onMarkAsRead, onNavigateTab };
}

async function clickElement(el: Element) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = ReactDOM.createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("DirectNotificationAlertModal read semantics", () => {
  it("tapping the card body marks it read (admin sees Seen) and dismisses", async () => {
    const { onDismiss, onMarkAsRead } = renderModal(makeNotification());
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    await clickElement(dialog!);
    expect(onMarkAsRead).toHaveBeenCalledWith("direct_notif_modal_1");
    expect(mocks.markRead).toHaveBeenCalledWith("direct_notif_modal_1");
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("primary button marks read and dismisses", async () => {
    const { onDismiss, onMarkAsRead } = renderModal(makeNotification());
    const btn = [...container.querySelectorAll("button")].find((b) =>
      (b.textContent || "").includes("ठीक है, समझ गया")
    );
    expect(btn).toBeTruthy();
    await clickElement(btn!);
    expect(onMarkAsRead).toHaveBeenCalledTimes(1);
    expect(mocks.markRead).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("X button dismisses WITHOUT marking read", async () => {
    const { onDismiss, onMarkAsRead } = renderModal(makeNotification());
    const btn = container.querySelector('button[aria-label="बंद करें"]');
    expect(btn).toBeTruthy();
    await clickElement(btn!);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onMarkAsRead).not.toHaveBeenCalled();
    expect(mocks.markRead).not.toHaveBeenCalled();
  });

  it("'बाद में देखूँगा' dismisses WITHOUT marking read", async () => {
    const { onDismiss, onMarkAsRead } = renderModal(makeNotification());
    const btn = [...container.querySelectorAll("button")].find((b) =>
      (b.textContent || "").includes("बाद में देखूँगा")
    );
    expect(btn).toBeTruthy();
    await clickElement(btn!);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onMarkAsRead).not.toHaveBeenCalled();
    expect(mocks.markRead).not.toHaveBeenCalled();
  });

  it("open_tab primary marks read first, then dismisses and navigates", async () => {
    const { onDismiss, onMarkAsRead, onNavigateTab } = renderModal(
      makeNotification({ actionType: "open_tab", actionData: { tab: "live_tests" } })
    );
    const btn = [...container.querySelectorAll("button")].find((b) =>
      (b.textContent || "").includes("Section खोलें")
    );
    expect(btn).toBeTruthy();
    await clickElement(btn!);
    expect(onMarkAsRead).toHaveBeenCalledWith("direct_notif_modal_1");
    expect(mocks.markRead).toHaveBeenCalledWith("direct_notif_modal_1");
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onNavigateTab).toHaveBeenCalledWith("live_tests");
  });

  it("open_link primary opens Telegram URL synchronously before markRead finishes", async () => {
    const order: string[] = [];
    mocks.openLink.mockImplementationOnce(() => {
      order.push("openLink");
      return Promise.resolve(true);
    });
    let resolveMarkRead!: (v: boolean) => void;
    mocks.markRead.mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          order.push("markRead:start");
          resolveMarkRead = resolve;
        })
    );

    const { onDismiss, onMarkAsRead } = renderModal(
      makeNotification({
        actionType: "open_link",
        actionData: { url: "t.me/dishapyq20" },
      })
    );
    const btn = [...container.querySelectorAll("button")].find((b) =>
      (b.textContent || "").includes("Link खोलें")
    );
    expect(btn).toBeTruthy();
    await act(async () => {
      btn!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });

    expect(mocks.openLink).toHaveBeenCalledWith("https://t.me/dishapyq20");
    expect(order[0]).toBe("openLink");
    expect(onMarkAsRead).toHaveBeenCalledWith("direct_notif_modal_1");
    expect(onDismiss).not.toHaveBeenCalled();

    await act(async () => {
      resolveMarkRead(true);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
