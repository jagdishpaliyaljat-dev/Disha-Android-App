// @vitest-environment jsdom
// Editorial & Users redesign: grouped Content/People navigation, no
// Current Affairs tab anywhere in the AdminTab shell, and Alerts keeps
// only the Smart Notification Hub (no Quick Broadcast workspace toggle).
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EditorialTabsNav } from "../src/components/admin/EditorialTabsNav";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function renderNav(overrides: Partial<React.ComponentProps<typeof EditorialTabsNav>> = {}) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = ReactDOM.createRoot(container);
  const onChange = vi.fn();
  const props: React.ComponentProps<typeof EditorialTabsNav> = {
    value: "news",
    onChange,
    canViewContent: true,
    canViewUsers: true,
    canViewSupport: true,
    canSendBroadcasts: true,
    ...overrides,
  };
  act(() => {
    root.render(<EditorialTabsNav {...props} />);
  });
  return { container, root, onChange };
}

describe("EditorialTabsNav", () => {
  let cleanup: (() => void) | null = null;

  const setup = (overrides?: Partial<React.ComponentProps<typeof EditorialTabsNav>>) => {
    const r = renderNav(overrides);
    cleanup = () => {
      act(() => r.root.unmount());
      r.container.remove();
      cleanup = null;
    };
    return r;
  };

  afterEach(() => {
    cleanup?.();
  });

  it("groups tabs under Content & Media and People & Support with current destinations", () => {
    const { container } = setup();
    expect(container.textContent).toContain("Content & Media");
    expect(container.textContent).toContain("People & Support");
    for (const label of ["Banners", "Doubts", "Inbox"]) {
      expect(container.textContent).toContain(label);
    }
    expect(container.textContent).not.toContain("Alerts");
    expect(container.textContent).not.toContain("Current Affairs");
  });

  it("marks the active tab and reports clicks", () => {
    const { container, onChange } = setup({ value: "banners" });
    const bannersBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === "Banners"
    );
    expect(bannersBtn?.getAttribute("aria-pressed")).toBe("true");

    const doubtsBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === "Doubts"
    ) as HTMLButtonElement;
    expect(doubtsBtn).toBeTruthy();
    act(() => {
      doubtsBtn.click();
    });
    expect(onChange).toHaveBeenCalledWith("doubts");
  });

  it("hides people tabs without support permission", () => {
    const { container } = setup({ canViewSupport: false });
    expect(container.textContent).toContain("Banners");
    expect(container.textContent).not.toContain("Doubts");
    expect(container.textContent).not.toContain("Inbox");
  });
});

describe("Editorial shell removals (AdminTab source)", () => {
  const adminTabSrc = readFileSync(
    resolve(process.cwd(), "src/components/AdminTab.tsx"),
    "utf8"
  );

  beforeEach(() => {
    // Source-level assertions only; no component mounts needed.
  });

  it("uses the grouped EditorialTabsNav", () => {
    expect(adminTabSrc).toContain("EditorialTabsNav");
  });

  it("has no Current Affairs tab, render branch or lazy section left", () => {
    expect(adminTabSrc).not.toContain("current_affairs");
    expect(adminTabSrc).not.toContain("AdminCurrentAffairsSection");
  });

  it("Notifications is a standalone AdminPillar rendering AdminNotificationsPage (no SmartNotificationHub)", () => {
    expect(adminTabSrc).not.toContain("Quick Broadcast");
    expect(adminTabSrc).not.toContain("notifWorkspaceMode");
    expect(adminTabSrc).not.toContain("AdminNotificationBroadcastSection");
    expect(adminTabSrc).not.toContain("SmartNotificationHub");
    expect(adminTabSrc).toContain("AdminNotificationsPage");
    expect(adminTabSrc).toContain('activePillar === "notifications"');
  });
});
