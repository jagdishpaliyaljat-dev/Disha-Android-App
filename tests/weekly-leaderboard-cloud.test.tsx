// @vitest-environment jsdom
// Regression (E2E audit P1-7): WeeklyLeaderboard previously read ONLY
// localStorage, so students never saw other users. It must fetch the
// cloud board (leaderboard_entries) via LeaderboardManagerService and
// merge it over the local cache (cloud wins per user).
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { WeeklyLeaderboard } from "../src/components/WeeklyLeaderboard";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const WEEK = "2026-12-07";

vi.mock("../src/utils/leaderboardManagerService", () => ({
  LeaderboardManagerService: {
    getStartOfWeekId: () => WEEK,
    fetchWeeklyLeaderboardAsync: async () => [
      {
        userId: "cloud_rival", userName: "Cloud Rival", weekId: WEEK,
        totalAttempted: 40, totalCorrect: 34, averageAccuracy: 85,
        totalPoints: 340, streakDays: 3, isBanned: false, updatedAt: "2026-12-13T00:00:00.000Z",
      },
      {
        userId: "u_me", userName: "Me Myself", weekId: WEEK,
        totalAttempted: 10, totalCorrect: 9, averageAccuracy: 90,
        totalPoints: 90, streakDays: 1, isBanned: false, updatedAt: "2026-12-13T00:00:00.000Z",
      },
    ],
  },
}));

vi.mock("../src/services/payment/featureAccessService", () => ({
  canAccess: () => ({ allowed: true, message: "" }),
}));

vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: vi.fn(),
}));

describe("WeeklyLeaderboard cloud merge (P1-7 regression)", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    localStorage.clear();
    // Stale same-device rows: my old local score + a device-only user.
    localStorage.setItem(`disha2020_weekly_lb_${WEEK}`, JSON.stringify([
      { userId: "u_me", userName: "Me Old", weekId: WEEK, totalAttempted: 2, totalCorrect: 1, averageAccuracy: 50, totalPoints: 10, updatedAt: "2026-12-07T00:00:00.000Z" },
      { userId: "local_only", userName: "Device Friend", weekId: WEEK, totalAttempted: 5, totalCorrect: 5, averageAccuracy: 100, totalPoints: 50, updatedAt: "2026-12-07T00:00:00.000Z" },
    ]));
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("shows cloud users, cloud score wins for self, local-only rows kept as fallback", async () => {
    await act(async () => {
      root.render(<WeeklyLeaderboard userProfile={{ id: "u_me", name: "Me Myself" } as any} />);
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });

    const text = container.textContent || "";
    expect(text).toContain("Cloud Rival");      // from cloud
    expect(text).toContain("340");              // cloud points
    expect(text).toContain("Device Friend");    // local fallback kept
    expect(text).toContain("90");               // my cloud points (not stale 10)
    expect(text).not.toContain("Me Old");       // stale local name replaced by cloud
  });
});
