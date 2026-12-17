// @vitest-environment jsdom
// Regression (E2E audit P1-8): when starting a PYQ paper fails (e.g. the
// question fetch throws), PYQVaultTab previously only console.error'd —
// the student tapped Practice/Exam and nothing happened. A visible error
// toast must be shown and no session started.
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { PYQVaultTab } from "../src/components/PYQVaultTab";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const paper = {
  id: "pyq_fail_1",
  title: "RAS Pre 2023 Paper",
  exam: "RAS",
  examBoard: "RPSC",
  paperYear: 2023,
  subjectId: "s1",
  durationMinutes: 180,
  marksPerQuestion: 1,
  negativeMarking: 0.33,
  questions: [],
  questionIds: [],
  isPublished: true,
};

vi.mock("../src/utils/pyqStorage", () => ({
  subscribeToPublishedPYQPapers: (cb: any) => { cb([paper]); return () => {}; },
  fetchPYQPapers: async () => [paper],
  fetchMCQsByPYQPaper: async () => { throw new Error("network down"); },
  loadLocalPYQAttempts: () => [],
  recordPYQAttempt: vi.fn(),
  savePYQPaper: vi.fn(),
}));

vi.mock("../src/services/payment/featureAccessService", () => ({
  canAccess: () => ({ allowed: true, message: "" }),
  trackFeatureUsage: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../src/utils/userProfileStorage", () => ({
  loadUserProfile: () => ({ id: "u1", email: "a@b.c", role: "student" }),
}));

vi.mock("../src/utils/pdfGenerator", () => ({
  exportQuestionsToPDF: vi.fn(),
}));

vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: vi.fn(),
  playClickSound: vi.fn(),
}));

const toastCalls = vi.hoisted(() => ({ calls: [] as string[] }));

vi.mock("../src/utils/adminToast", () => ({
  showAppToast: (msg: string) => { toastCalls.calls.push(msg); },
  triggerAdminToast: (msg: string) => { toastCalls.calls.push(String(msg)); },
  showAdminToast: (msg: string) => { toastCalls.calls.push(String(msg)); },
  triggerDatabaseSavedToast: vi.fn(),
}));

describe("PYQVaultTab start failure (P1-8 regression)", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;
  let onStartSession: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    toastCalls.calls.length = 0;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
    onStartSession = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.querySelectorAll("[data-admin-toast], .admin-toast").forEach((el) => el.remove());
    vi.restoreAllMocks();
  });

  it("shows an error toast and does not start a session when fetching questions throws", async () => {
    await act(async () => {
      root.render(<PYQVaultTab onStartSession={onStartSession} />);
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });

    // Open the exam-wise folder first if cards are grouped inside folders
    if (!container.querySelector("#btn-start-pyq-pyq_fail_1")) {
      const folderBtn = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
        (b.textContent || "").includes("1 Paper") || (b.textContent || "").includes("Papers")
      );
      if (folderBtn) {
        await act(async () => { folderBtn.click(); });
        await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
      }
    }

    const examBtn = container.querySelector<HTMLButtonElement>("#btn-start-pyq-pyq_fail_1");
    expect(examBtn, "exam start button").toBeTruthy();
    await act(async () => { examBtn!.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });

    expect(onStartSession).not.toHaveBeenCalled();
    expect(toastCalls.calls.some((m) => m.includes("Could not start this paper"))).toBe(true);
  });
});
