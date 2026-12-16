// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AdminNotificationsPage } from "../src/components/admin/notifications/AdminNotificationsPage";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const sendBroadcastMock = vi.fn().mockResolvedValue({ success: true, id: "bcast_1" });
const fetchActiveBroadcastsMock = vi.fn().mockResolvedValue([
  {
    id: "bcast_old_1",
    title: "Old Live Test",
    hindiTitle: "पुराना लाइव टेस्ट",
    message: "Test is live now",
    hindiMessage: "टेस्ट अभी लाइव है",
    category: "test",
    priority: "normal",
    targetExam: "all",
    actionType: "start_test",
    actionPayload: { tab: "live_tests" },
    createdAt: "2026-12-15T10:00:00.000Z",
    isActive: true,
  },
]);
const deleteBroadcastMock = vi.fn().mockResolvedValue(true);
const sendDirectMock = vi.fn().mockResolvedValue({ success: true });
const searchStudentsMock = vi.fn().mockResolvedValue({
  students: [{ id: "stu-1", displayName: "Aarav Sharma", email: "aarav@example.com", isPremium: false }],
  total: 1,
});

vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: vi.fn(),
  playClickSound: vi.fn(),
}));

vi.mock("../src/utils/adminToast", () => ({
  triggerAdminToast: vi.fn(),
}));

vi.mock("../src/lib/supabase", () => ({
  isSupabaseConfigured: () => false,
  supabase: {
    functions: { invoke: vi.fn().mockResolvedValue({ data: { success: true }, error: null }) },
    from: () => ({
      select: () => ({
        order: () => ({
          limit: () => Promise.resolve({ data: [], error: null }),
        }),
      }),
    }),
  },
}));

vi.mock("../src/utils/broadcastNotificationService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/utils/broadcastNotificationService")>();
  return {
    ...actual,
    sendBroadcastNotification: (...args: any[]) => sendBroadcastMock(...args),
    fetchActiveBroadcasts: (...args: any[]) => fetchActiveBroadcastsMock(...args),
    deleteBroadcastNotification: (...args: any[]) => deleteBroadcastMock(...args),
  };
});

vi.mock("../src/services/admin/studentCrmService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/services/admin/studentCrmService")>();
  return {
    ...actual,
    searchStudentDirectory: (...args: any[]) => searchStudentsMock(...args),
    sendDirectStudentNotification: (...args: any[]) => sendDirectMock(...args),
  };
});

describe("AdminNotificationsPage (Minimal Standalone Notifications UI)", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    vi.clearAllMocks();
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

  it("renders minimal Send & History tabs without Exam Filter or Safety Guardrails", () => {
    act(() => {
      root.render(<AdminNotificationsPage adminEmail="admin@disha.test" />);
    });

    expect(container.textContent).toContain("Notifications");
    expect(container.textContent).toContain("Send");
    expect(container.textContent).toContain("History");
    expect(container.textContent).toContain("All Students");
    expect(container.textContent).toContain("Direct Student");

    // Explicitly removed per user request
    expect(container.textContent).not.toContain("Target Exam");
    expect(container.textContent).not.toContain("Quiet Hours");
    expect(container.textContent).not.toContain("Safety Guardrails");
    expect(container.textContent).not.toContain("A/B Test");
  });

  it("applies a quick template and dispatches a broadcast after confirmation", async () => {
    act(() => {
      root.render(<AdminNotificationsPage adminEmail="admin@disha.test" />);
    });

    const liveTestTpl = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Live Test")
    ) as HTMLButtonElement;
    expect(liveTestTpl).toBeTruthy();

    act(() => {
      liveTestTpl.click();
    });

    const titleInput = container.querySelector("#notif-title") as HTMLInputElement;
    expect(titleInput.value).toContain("लाइव टेस्ट");

    const submitBtn = container.querySelector('button[type="submit"]') as HTMLButtonElement;
    act(() => {
      submitBtn.click();
    });

    // Confirmation dialog opens
    expect(container.textContent).toContain("Confirm Send");
    const confirmBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Send Now")
    ) as HTMLButtonElement;
    expect(confirmBtn).toBeTruthy();

    await act(async () => {
      confirmBtn.click();
    });

    expect(sendBroadcastMock).toHaveBeenCalledTimes(1);
    expect(sendBroadcastMock.mock.calls[0][0]).toMatchObject({
      targetExam: "all",
      category: "test",
    });
  });

  it("switches to History tab and loads active broadcasts with Resend & Delete", async () => {
    act(() => {
      root.render(<AdminNotificationsPage adminEmail="admin@disha.test" />);
    });

    const historyTab = Array.from(container.querySelectorAll('[role="tab"]')).find((b) =>
      b.textContent?.includes("History")
    ) as HTMLButtonElement;

    await act(async () => {
      historyTab.click();
    });

    expect(fetchActiveBroadcastsMock).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("पुराना लाइव टेस्ट");

    const deleteIconBtn = container.querySelector('button[aria-label="Delete broadcast"]') as HTMLButtonElement;
    act(() => {
      deleteIconBtn.click();
    });

    const confirmDeleteBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "Confirm"
    ) as HTMLButtonElement;
    expect(confirmDeleteBtn).toBeTruthy();

    await act(async () => {
      confirmDeleteBtn.click();
    });

    expect(deleteBroadcastMock).toHaveBeenCalledWith("bcast_old_1");
  });
});
