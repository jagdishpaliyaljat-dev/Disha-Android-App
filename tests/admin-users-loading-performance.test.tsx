// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let realtimeListener: (() => void) | null = null;
const mockSearch = vi.fn();
const mockGetCached = vi.fn();

vi.mock("../src/services/admin/studentCrmService", () => ({
  getCachedStudentDirectory: (...args: any[]) => mockGetCached(...args),
  searchStudentDirectory: (...args: any[]) => mockSearch(...args),
}));

vi.mock("../src/utils/userManagementStorage", () => ({
  subscribeToProfilesChanges: (fn: () => void) => {
    realtimeListener = fn;
    return () => {
      realtimeListener = null;
    };
  },
}));

import { StudentDirectoryTab } from "../src/components/admin/crm/StudentDirectoryTab";

const SAMPLE_STUDENT = {
  id: "stu-1",
  displayName: "Ravi Kumar",
  email: "ravi@example.com",
  phone: "9876543210",
  piiMasked: false,
  registrationDate: new Date().toISOString(),
  lastActiveAt: new Date().toISOString(),
  accountStatus: "active" as const,
  targetExam: "REET",
  isPremium: false,
  premiumPlan: "free",
  subscriptionExpiry: null,
  suspiciousFlag: false,
  deletionStatus: "none",
  role: "student",
  staffRole: "student",
  streakDays: 3,
  signupPlatform: "android" as const,
};

let container: HTMLDivElement;
let root: ReactDOM.Root;

beforeEach(() => {
  vi.clearAllMocks();
  realtimeListener = null;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = ReactDOM.createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("StudentDirectoryTab instant loading & caching", () => {
  it("paints cached students synchronously on mount without showing skeleton or delay", async () => {
    mockGetCached.mockReturnValue({
      isFresh: true,
      result: {
        students: [SAMPLE_STUDENT],
        total: 1,
        page: 1,
        pageSize: 50,
        piiMasked: false,
      },
    });

    await act(async () => {
      root.render(<StudentDirectoryTab role="super_admin" onSelectStudent={vi.fn()} />);
    });

    expect(container.textContent).toContain("Ravi Kumar");
    expect(container.textContent).not.toContain("Loading students");
    expect(container.querySelector(".disha-shimmer")).toBeNull();
    // Fresh cache avoids redundant network request on mount
    expect(mockSearch).not.toHaveBeenCalled();
  });

  it("fires searchStudentDirectory immediately on uncached mount (no 200ms debounce delay)", async () => {
    mockGetCached.mockReturnValue(null);
    mockSearch.mockResolvedValue({
      students: [SAMPLE_STUDENT],
      total: 1,
      page: 1,
      pageSize: 50,
      piiMasked: false,
    });

    await act(async () => {
      root.render(<StudentDirectoryTab role="super_admin" onSelectStudent={vi.fn()} />);
    });

    expect(mockSearch).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("Ravi Kumar");
  });

  it("keeps visible students during background realtime refresh instead of resetting to skeleton", async () => {
    mockGetCached.mockReturnValue({
      isFresh: true,
      result: {
        students: [SAMPLE_STUDENT],
        total: 1,
        page: 1,
        pageSize: 50,
        piiMasked: false,
      },
    });

    let resolveBg!: (v: any) => void;
    mockSearch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveBg = resolve;
        })
    );

    await act(async () => {
      root.render(<StudentDirectoryTab role="super_admin" onSelectStudent={vi.fn()} />);
    });

    expect(container.textContent).toContain("Ravi Kumar");
    expect(realtimeListener).toBeTruthy();

    await act(async () => {
      realtimeListener?.();
    });

    // Existing row stays visible while background refresh is in flight
    expect(container.textContent).toContain("Ravi Kumar");
    expect(container.querySelector(".disha-shimmer")).toBeNull();

    await act(async () => {
      resolveBg({
        students: [SAMPLE_STUDENT, { ...SAMPLE_STUDENT, id: "stu-2", displayName: "Pooja Sharma" }],
        total: 2,
        page: 1,
        pageSize: 50,
        piiMasked: false,
      });
    });

    expect(container.textContent).toContain("Pooja Sharma");
  });

  it("ignores stale out-of-order responses", async () => {
    mockGetCached.mockReturnValue(null);
    const resolvers: Array<(v: any) => void> = [];
    mockSearch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvers.push(resolve);
        })
    );

    await act(async () => {
      root.render(<StudentDirectoryTab role="super_admin" onSelectStudent={vi.fn()} />);
    });

    // Trigger a newer filter request before first request resolves
    const vipBtn = [...container.querySelectorAll("button")].find(
      (b) => (b.textContent || "").trim() === "VIP"
    ) as HTMLButtonElement;
    await act(async () => {
      vipBtn.click();
    });

    expect(resolvers.length).toBe(2);

    // Resolve newer request first
    await act(async () => {
      resolvers[1]({
        students: [{ ...SAMPLE_STUDENT, id: "stu-new", displayName: "Fresh User" }],
        total: 1,
        page: 1,
        pageSize: 50,
        piiMasked: false,
      });
    });
    expect(container.textContent).toContain("Fresh User");

    // Late stale response MUST NOT overwrite Fresh User
    await act(async () => {
      resolvers[0]({
        students: [{ ...SAMPLE_STUDENT, id: "stu-old", displayName: "Stale User" }],
        total: 1,
        page: 1,
        pageSize: 50,
        piiMasked: false,
      });
    });
    expect(container.textContent).toContain("Fresh User");
    expect(container.textContent).not.toContain("Stale User");
  });
});
