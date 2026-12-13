// @vitest-environment jsdom
// Regression (E2E audit P1-11): LiveTestsTab must
//  - NOT allow starting a test before its startTime (upcoming tests were
//    startable, with a Start button and a LIVE badge)
//  - exclude tests whose endTime has passed (and keep excluding them as
//    the ticking clock advances, not only on data refresh)
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { LiveTestsTab } from "../src/components/LiveTestsTab";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();
const q1 = { id: "lq1", text: "Q?", options: ["A", "B", "C", "D"], correctIndex: 0, explanation: "" };

const baseTest = {
  examCategory: "RAS",
  durationMinutes: 60,
  totalMarks: 100,
  marksPerQuestion: 2,
  negativeMarking: 0.66,
  questionCount: 1,
  questions: [q1],
  createdAt: "",
};

vi.mock("../src/utils/liveTestStorage", () => ({
  subscribeToLiveTests: (cb: any) => {
    cb([
      { ...baseTest, id: "t_future", title: "Future Mock", status: "upcoming", startTime: iso(3_600_000), endTime: iso(7_200_000) },
      { ...baseTest, id: "t_running", title: "Running Mock", status: "live", startTime: iso(-3_600_000), endTime: iso(3_600_000) },
      { ...baseTest, id: "t_ended", title: "Ended Mock", status: "live", startTime: iso(-7_200_000), endTime: iso(-1_000) },
      { ...baseTest, id: "t_dateless", title: "Dateless Upcoming", status: "upcoming" },
    ]);
    return () => {};
  },
  fetchLiveTestSubmissions: async () => [],
  fetchLiveTests: async () => [],
  fetchMCQsByLiveTest: async () => [],
  deleteLiveTest: vi.fn(),
}));

vi.mock("../src/services/payment/featureAccessService", () => ({
  canAccess: () => ({ allowed: true, message: "" }),
  consumeFeatureQuota: vi.fn().mockResolvedValue(undefined),
  applyTestHistoryRetentionFilter: (subs: any) => subs,
  isUserActivePremium: () => true,
}));

vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: vi.fn(),
  playClickSound: vi.fn(),
}));

describe("LiveTestsTab schedule gate (P1-11 regression)", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;
  let onStartSession: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
    onStartSession = vi.fn();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const renderTab = async () => {
    await act(async () => {
      root.render(
        <LiveTestsTab
          onStartSession={onStartSession}
          userProfile={{ id: "u1", email: "a@b.c", role: "student" } as any}
        />
      );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  };

  const cardFor = (title: string) => {
    const h = Array.from(container.querySelectorAll("h3")).find((x) => x.textContent?.includes(title));
    return h?.closest("article") || null;
  };

  it("shows upcoming tests as UPCOMING with a disabled start button, and hides ended tests", async () => {
    await renderTab();

    expect(container.textContent).toContain("Future Mock");
    expect(container.textContent).toContain("UPCOMING");
    expect(container.textContent).not.toContain("Ended Mock");

    const futureCard = cardFor("Future Mock");
    expect(futureCard, "future card").toBeTruthy();
    const startBtn = Array.from(futureCard!.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Start Live Test")
    );
    expect(startBtn, "no enabled Start button for upcoming test").toBeUndefined();
    const disabledBtn = Array.from(futureCard!.querySelectorAll("button")).find((b) =>
      (b as HTMLButtonElement).disabled && b.textContent?.includes("Starts")
    );
    expect(disabledBtn, "disabled Starts-at button").toBeTruthy();

    const datelessCard = cardFor("Dateless Upcoming");
    expect(datelessCard, "dateless upcoming card").toBeTruthy();
    expect(
      Array.from(datelessCard!.querySelectorAll("button")).some((b) => b.textContent?.includes("Start Live Test"))
    ).toBe(false);
  });

  it("still starts a currently-live test normally", async () => {
    await renderTab();
    const runningCard = cardFor("Running Mock");
    expect(runningCard, "running card").toBeTruthy();
    const startBtn = Array.from(runningCard!.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Start Live Test")
    );
    expect(startBtn).toBeTruthy();
    await act(async () => { startBtn!.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(onStartSession).toHaveBeenCalledTimes(1);
    expect(onStartSession.mock.calls[0][0].testId).toBe("t_running");
  });
});
