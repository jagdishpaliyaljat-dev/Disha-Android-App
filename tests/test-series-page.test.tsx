// @vitest-environment jsdom
// Regression (E2E audit P0-1): TestSeriesPage must
//  - show ONLY tests matching the active series exam (previously `|| true`
//    showed every live test in every series)
//  - refuse to start a test whose questions cannot be resolved, instead of
//    silently substituting pooled/local questions into a scored session
//  - apply the same mock_tests VIP gate as LiveTestsTab
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { TestSeriesPage } from "../src/components/TestSeriesPage";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const state = vi.hoisted(() => ({
  accessAllowed: true,
  isPremium: true,
}));

const q = (id: string) => ({
  id,
  text: `Question ${id}`,
  options: ["A", "B", "C", "D"],
  correctIndex: 0,
  explanation: "",
});

const coaching = { id: "coach1", name: "Test Coaching", isActive: true, order: 0, createdAt: "", updatedAt: "" };
const exam = { id: "exam1", coachingId: "coach1", examName: "RAS", isActive: true, order: 0, createdAt: "", updatedAt: "" };
const series = {
  id: "series1", coachingId: "coach1", examId: "exam1", seriesName: "RAS Series",
  testIds: [] as string[], isActive: true, order: 0, createdAt: "", updatedAt: "",
};

const liveTests = [
  {
    id: "t_ras", title: "RAS Mock One", examCategory: "RAS", status: "live",
    durationMinutes: 60, totalMarks: 100, marksPerQuestion: 2, negativeMarking: 0.66,
    questionCount: 1, questions: [q("q_ras_1")], createdAt: "",
  },
  {
    id: "t_ssc", title: "SSC Mock Other", examCategory: "SSC", status: "live",
    durationMinutes: 60, totalMarks: 100, marksPerQuestion: 2, negativeMarking: 0.66,
    questionCount: 1, questions: [q("q_ssc_1")], createdAt: "",
  },
  {
    id: "t_empty", title: "RAS Empty Mock", examCategory: "RAS", status: "live",
    durationMinutes: 60, totalMarks: 100, marksPerQuestion: 2, negativeMarking: 0.66,
    questionCount: 0, questions: [], createdAt: "",
  },
];

vi.mock("../src/utils/coachingHierarchyStorage", () => ({
  subscribeToCoachings: (cb: any) => { cb([coaching]); return () => {}; },
  subscribeToCoachingExams: (_id: string, cb: any) => { cb([exam]); return () => {}; },
  subscribeToCoachingTestSeries: (_c: string, _e: string, cb: any) => { cb([series]); return () => {}; },
}));

vi.mock("../src/utils/liveTestStorage", () => ({
  subscribeToLiveTests: (cb: any) => { cb(liveTests); return () => {}; },
  fetchLiveTestSubmissions: async () => [],
  fetchMCQsByLiveTest: async () => [],
}));

vi.mock("../src/services/payment/featureAccessService", () => ({
  canAccess: () => ({ allowed: state.accessAllowed, message: "VIP only" }),
  consumeFeatureQuota: vi.fn().mockResolvedValue(undefined),
  isUserActivePremium: () => state.isPremium,
}));

describe("TestSeriesPage P0-1 regression", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;
  let onStartSession: ReturnType<typeof vi.fn>;

  const renderPage = async () => {
    onStartSession = vi.fn();
    await act(async () => {
      root.render(
        <TestSeriesPage
          coachingId="coach1"
          examId="exam1"
          seriesId="series1"
          onNavigate={vi.fn()}
          onStartSession={onStartSession}
          userProfile={{ id: "u1", role: "student" } as any}
        />
      );
    });
  };

  const clickStartFor = async (title: string) => {
    const headings = Array.from(container.querySelectorAll("h3"));
    const heading = headings.find((h) => h.textContent?.includes(title));
    expect(heading, `test card for ${title}`).toBeTruthy();
    const card = heading!.closest("div")!.parentElement!;
    const btn = Array.from(card.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Start Test")
    );
    expect(btn, `start button for ${title}`).toBeTruthy();
    await act(async () => {
      btn!.click();
    });
  };

  beforeEach(() => {
    state.accessAllowed = true;
    state.isPremium = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.querySelectorAll("[data-admin-toast]").forEach((el) => el.remove());
  });

  it("shows only RAS-matching tests, not the SSC test", async () => {
    await renderPage();
    expect(container.textContent).toContain("RAS Mock One");
    expect(container.textContent).toContain("RAS Empty Mock");
    expect(container.textContent).not.toContain("SSC Mock Other");
  });

  it("starts the RAS test with its own questions only", async () => {
    await renderPage();
    await clickStartFor("RAS Mock One");
    expect(onStartSession).toHaveBeenCalledTimes(1);
    expect(onStartSession.mock.calls[0][0].questionIds).toEqual(["q_ras_1"]);
    expect(onStartSession.mock.calls[0][0].testId).toBe("t_ras");
  });

  it("refuses to start a test with no resolvable questions (no pooled substitution)", async () => {
    await renderPage();
    await clickStartFor("RAS Empty Mock");
    expect(onStartSession).not.toHaveBeenCalled();
  });

  it("blocks start when mock_tests access is denied (VIP gate)", async () => {
    state.accessAllowed = false;
    await renderPage();
    await clickStartFor("RAS Mock One");
    expect(onStartSession).not.toHaveBeenCalled();
  });

  it("renders direct tests under Level 2 Test Series Name when no optional Test Name Series is selected", async () => {
    liveTests.push({
      id: "t_direct_ras",
      title: "RAS Direct Mock",
      examCategory: "RAS",
      examId: "exam1",
      status: "live",
      durationMinutes: 60,
      totalMarks: 100,
      marksPerQuestion: 2,
      negativeMarking: 0.66,
      questionCount: 1,
      questions: [q("q_direct_1")],
      createdAt: "",
    } as any);
    onStartSession = vi.fn();
    await act(async () => {
      root.render(
        <TestSeriesPage
          coachingId="coach1"
          examId="exam1"
          seriesId={null}
          onNavigate={vi.fn()}
          onStartSession={onStartSession}
          userProfile={{ id: "u1", role: "student" } as any}
        />
      );
    });
    expect(container.textContent).toContain("RAS Direct Mock");
    await clickStartFor("RAS Direct Mock");
    expect(onStartSession).toHaveBeenCalledTimes(1);
    expect(onStartSession.mock.calls[0][0].testId).toBe("t_direct_ras");
    liveTests.pop();
  });
});
