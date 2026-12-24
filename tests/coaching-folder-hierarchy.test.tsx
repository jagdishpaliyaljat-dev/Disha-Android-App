// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { CoachingManagerPanel } from "../src/components/admin/tests/CoachingManagerPanel";
import { CoachingHierarchySection } from "../src/components/CoachingHierarchySection";
import {
  moveItemById,
  sortTestsBySeriesOrder,
  testBelongsDirectlyToExamSeries,
} from "../src/components/admin/tests/testManagementUtils";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const COACHINGS = [
  { id: "c1", name: "Utkarsh Classes", isActive: true, order: 0, createdAt: "", updatedAt: "" },
  { id: "c2", name: "Kalam Academy", isActive: true, order: 1, createdAt: "", updatedAt: "" },
];
const EXAMS = [
  { id: "e1", coachingId: "c1", examName: "RAS Pre", isActive: true, order: 0, createdAt: "", updatedAt: "" },
  { id: "e2", coachingId: "c1", examName: "REET Level 1", isActive: true, order: 1, createdAt: "", updatedAt: "" },
];
const SERIES = [
  {
    id: "s1",
    coachingId: "c1",
    examId: "e1",
    seriesName: "RAS 2026 Batch",
    badge: "New",
    testIds: ["t1", "t2"],
    isActive: true,
    order: 0,
    createdAt: "",
    updatedAt: "",
  },
  {
    id: "s2",
    coachingId: "c1",
    examId: "e1",
    seriesName: "RAS Mains",
    testIds: [],
    isActive: true,
    order: 1,
    createdAt: "",
    updatedAt: "",
  },
];
const LIVE_TESTS: any[] = [
  {
    id: "t1",
    title: "Mock Test Alpha",
    examCategory: "RAS Pre",
    status: "live",
    durationMinutes: 120,
    totalMarks: 200,
    marksPerQuestion: 2,
    negativeMarking: 0.66,
    questionCount: 100,
    questions: [],
    createdAt: "",
  },
  {
    id: "t2",
    title: "Mock Test Beta",
    examCategory: "RAS Pre",
    status: "live",
    durationMinutes: 120,
    totalMarks: 200,
    marksPerQuestion: 2,
    negativeMarking: 0.66,
    questionCount: 100,
    questions: [],
    createdAt: "",
  },
];

const mocks = vi.hoisted(() => ({
  reorderCoachings: vi.fn(async () => {}),
  reorderCoachingExams: vi.fn(async () => {}),
  reorderCoachingTestSeries: vi.fn(async () => {}),
  updateCoachingExam: vi.fn(async () => {}),
  updateCoachingTestSeries: vi.fn(async () => {}),
  saveLiveTest: vi.fn(async (t: any) => [t]),
}));

vi.mock("../src/utils/coachingHierarchyStorage", () => ({
  fetchCoachings: async () => COACHINGS,
  fetchCoachingExams: async () => EXAMS,
  fetchCoachingTestSeries: async () => SERIES,
  subscribeToCoachings: (cb: any) => { cb(COACHINGS); return () => {}; },
  subscribeToCoachingExams: (cid: string, cb: any) => {
    cb(EXAMS.filter((e) => e.coachingId === cid));
    return () => {};
  },
  subscribeToCoachingTestSeries: (cid: string, eid: string, cb: any) => {
    cb(SERIES.filter((s) => s.coachingId === cid && s.examId === eid));
    return () => {};
  },
  addCoaching: vi.fn(async (c: any) => ({ id: "c-new", ...c })),
  updateCoaching: vi.fn(async () => {}),
  deleteCoaching: vi.fn(async () => ({ success: true, message: "ok" })),
  addCoachingExam: vi.fn(async (e: any) => ({ id: "e-new", ...e })),
  updateCoachingExam: mocks.updateCoachingExam,
  deleteCoachingExam: vi.fn(async () => ({ success: true, message: "ok" })),
  addCoachingTestSeries: vi.fn(async (s: any) => ({ id: "s-new", ...s })),
  updateCoachingTestSeries: mocks.updateCoachingTestSeries,
  deleteCoachingTestSeries: vi.fn(async () => ({ success: true, message: "ok" })),
  reorderCoachings: mocks.reorderCoachings,
  reorderCoachingExams: mocks.reorderCoachingExams,
  reorderCoachingTestSeries: mocks.reorderCoachingTestSeries,
}));

vi.mock("../src/utils/liveTestStorage", () => ({
  saveLiveTest: mocks.saveLiveTest,
}));

vi.mock("../src/utils/adminToast", () => ({
  triggerAdminToast: vi.fn(),
}));

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

describe("Coaching folder hierarchy & reordering", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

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

  it("moveItemById and sortTestsBySeriesOrder preserve explicit ordering", () => {
    const moved = moveItemById(COACHINGS, "c2", -1);
    expect(moved.map((c) => c.id)).toEqual(["c2", "c1"]);

    const sorted = sortTestsBySeriesOrder(LIVE_TESTS, ["t2", "t1"]);
    expect(sorted.map((t) => t.id)).toEqual(["t2", "t1"]);
  });

  it("admin panel drills down 4 levels and reorders coaching folders, exam folders, series, and tests", async () => {
    await act(async () => {
      root.render(
        <CoachingManagerPanel
          liveTests={LIVE_TESTS}
          canManage={true}
          onCreateTestInSeries={vi.fn()}
        />
      );
    });
    await flush();

    // Level 1: Coaching Folders — Move Utkarsh Classes down
    const moveCoachingDown = container.querySelector('button[aria-label="Move Utkarsh Classes down"]') as HTMLButtonElement;
    expect(moveCoachingDown).toBeTruthy();
    await act(async () => { moveCoachingDown.click(); });
    expect(mocks.reorderCoachings).toHaveBeenCalledWith(["c2", "c1"]);

    // Open Utkarsh Classes -> Level 2: Exam Folders
    const openUtkarsh = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Utkarsh Classes")
    )!;
    await act(async () => { openUtkarsh.click(); });

    const moveExamDown = container.querySelector('button[aria-label="Move RAS Pre down"]') as HTMLButtonElement;
    expect(moveExamDown).toBeTruthy();
    await act(async () => { moveExamDown.click(); });
    expect(mocks.reorderCoachingExams).toHaveBeenCalledWith("c1", ["e2", "e1"]);

    // Open RAS Pre -> Level 3: Test Series
    const openExam = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("RAS Pre")
    )!;
    await act(async () => { openExam.click(); });

    const moveSeriesDown = container.querySelector('button[aria-label="Move RAS 2026 Batch down"]') as HTMLButtonElement;
    expect(moveSeriesDown).toBeTruthy();
    await act(async () => { moveSeriesDown.click(); });
    expect(mocks.reorderCoachingTestSeries).toHaveBeenCalledWith("c1", "e1", ["s2", "s1"]);

    // Open RAS 2026 Batch -> Level 4: Tests inside Series
    const openSeries = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("RAS 2026 Batch")
    )!;
    await act(async () => { openSeries.click(); });

    const moveTestUp = container.querySelector('button[aria-label="Move Mock Test Beta up"]') as HTMLButtonElement;
    expect(moveTestUp).toBeTruthy();
    await act(async () => { moveTestUp.click(); });
    expect(mocks.updateCoachingTestSeries).toHaveBeenCalledWith("s1", { testIds: ["t2", "t1"] });
  });

  it("student CoachingHierarchySection drills down Coaching -> Exam -> Series -> ordered Tests", async () => {
    await act(async () => {
      root.render(
        <CoachingHierarchySection
          liveTests={[LIVE_TESTS[1], LIVE_TESTS[0]]}
          submissions={[]}
          onStartLiveTest={vi.fn()}
          onStartSession={vi.fn()}
        />
      );
    });
    await flush();

    expect(container.textContent).toContain("Utkarsh Classes");
    expect(container.textContent).toContain("Kalam Academy");

    const utkarshBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Utkarsh Classes")
    )!;
    await act(async () => { utkarshBtn.click(); });
    expect(container.textContent).toContain("RAS Pre");

    const rasBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("RAS Pre")
    )!;
    await act(async () => { rasBtn.click(); });
    expect(container.textContent).toContain("RAS 2026 Batch");
    expect(container.textContent).toContain("New");

    const seriesBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("RAS 2026 Batch")
    )!;
    await act(async () => { seriesBtn.click(); });

    const headings = Array.from(container.querySelectorAll("h3")).map((h) => h.textContent);
    expect(headings[0]).toContain("Mock Test Alpha");
    expect(headings[1]).toContain("Mock Test Beta");
  });

  it("supports direct tests without optional Test Name Series and excludes grouped tests from direct list", async () => {
    const groupedTest: any = { ...LIVE_TESTS[0], seriesId: "s1", examId: "e1" };
    const directTest: any = { id: "t-direct", title: "Direct RAS Mock", examCategory: "RAS Pre", examId: "e1", status: "live", durationMinutes: 90, totalMarks: 100, marksPerQuestion: 2, negativeMarking: 0.66, questionCount: 50, questions: [], createdAt: "" };

    expect(testBelongsDirectlyToExamSeries(groupedTest, "e1", [], new Set(["t1"]))).toBe(false);
    expect(testBelongsDirectlyToExamSeries(directTest, "e1", [], new Set(["t1"]))).toBe(true);

    await act(async () => {
      root.render(
        <CoachingHierarchySection
          liveTests={[groupedTest, directTest]}
          submissions={[]}
          onStartLiveTest={vi.fn()}
          onStartSession={vi.fn()}
        />
      );
    });
    await flush();

    expect(container.textContent).toContain("Premium Test Series");
    const examBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Utkarsh Classes")
    )!;
    await act(async () => { examBtn.click(); });
    const tsBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("RAS Pre")
    )!;
    await act(async () => { tsBtn.click(); });

    // Both optional Test Name Series folder and Direct Test are visible, without duplicating grouped test.
    expect(container.textContent).toContain("RAS 2026 Batch");
    expect(container.textContent).toContain("Direct Tests");
    expect(container.textContent).toContain("Direct RAS Mock");
    expect(container.textContent).not.toContain("Mock Test Alpha");
  });

  it("admin panel shows Draft · Hidden badge and 1-tap Publish button for draft tests", async () => {
    const draftDirect: any = {
      ...LIVE_TESTS[0],
      id: "t-draft-1",
      title: "Draft Direct Test",
      examId: "e1",
      status: "draft",
    };

    await act(async () => {
      root.render(
        <CoachingManagerPanel
          liveTests={[draftDirect]}
          canManage={true}
          onCreateTestInSeries={vi.fn()}
        />
      );
    });
    await flush();

    const examBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Utkarsh Classes")
    )!;
    await act(async () => { examBtn.click(); });
    const tsBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("RAS Pre")
    )!;
    await act(async () => { tsBtn.click(); });

    expect(container.textContent).toContain("Draft · Hidden");
    const publishBtn = container.querySelector('button[aria-label="Publish Draft Direct Test"]') as HTMLButtonElement;
    expect(publishBtn, "Publish button").toBeTruthy();
    await act(async () => { publishBtn.click(); });
    expect(mocks.saveLiveTest).toHaveBeenCalledWith(
      expect.objectContaining({ id: "t-draft-1", status: "live" })
    );
  });
});
