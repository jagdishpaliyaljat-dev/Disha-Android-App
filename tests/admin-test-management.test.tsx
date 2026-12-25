// @vitest-environment jsdom
// Unified Admin Test Management hub: Live Tests + PYQ + Coaching Institute
// (create/edit/delete/duplicate, questions add/edit/delete/reorder, series
// link + create-in-series, RBAC hiding) plus pure helper unit tests.
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AdminTestManagementSection } from "../src/components/admin/tests/AdminTestManagementSection";
import {
  moveQuestion,
  findDuplicateQuestionIds,
  validateTestDraft,
  cloneLiveTest,
  filterLiveTests,
  testBelongsToSeries,
  buildManualQuestion,
  validateQuestionDraft,
} from "../src/components/admin/tests/testManagementUtils";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const Q1: any = { id: "q1", topicId: "t1", chapterId: "c1", text: "Capital of Rajasthan?", options: ["Jaipur", "Jodhpur", "Udaipur", "Kota"], correctIndex: 0, explanation: "Jaipur" };
const Q2: any = { id: "q2", topicId: "t1", chapterId: "c1", text: "2 + 2 = ?", options: ["3", "4", "5", "6"], correctIndex: 1, explanation: "" };

const LIVE_TEST: any = {
  id: "test-1",
  title: "RAS Pre Mock 1",
  hindiTitle: "RAS Pre Mock 1 Hindi",
  examCategory: "RAS Pre",
  status: "live",
  durationMinutes: 120,
  totalMarks: 200,
  marksPerQuestion: 2,
  negativeMarking: 0.66,
  questionCount: 2,
  questions: [Q1, Q2],
  instructions: "Attempt all",
  participantCount: 42,
  createdAt: "2026-12-01T00:00:00.000Z",
};

const PYQ_PAPER: any = {
  id: "pyq-1",
  title: "RPSC RAS Pre 2024",
  hindiTitle: "",
  examBoard: "RPSC",
  paperYear: "2024",
  category: "General Studies",
  description: "",
  durationMinutes: 180,
  totalMarks: 200,
  marksPerQuestion: 2,
  negativeMarking: 0.33,
  questionCount: 1,
  questions: [Q1],
  isPublished: true,
  createdAt: "2026-12-01T00:00:00.000Z",
};

const COACHING: any = { id: "coaching-1", name: "Utkarsh Classes", isActive: true, order: 0, createdAt: "", updatedAt: "" };
const EXAM: any = { id: "exam-1", coachingId: "coaching-1", examName: "RAS Pre", isActive: true, order: 0, createdAt: "", updatedAt: "" };
const SERIES: any = { id: "series-1", coachingId: "coaching-1", examId: "exam-1", seriesName: "RAS Pre 2026 Batch", badge: "New", testIds: ["test-1"], isActive: true, order: 0, createdAt: "", updatedAt: "" };

const svc = vi.hoisted(() => ({
  saveLiveTest: vi.fn(async (t: any) => [t]),
  deleteLiveTest: vi.fn(async () => []),
  savePYQPaper: vi.fn(async (p: any) => [p]),
  deletePYQPaper: vi.fn(async () => []),
  addCoaching: vi.fn(async (c: any) => ({ id: "coaching-new", ...c })),
  updateCoachingTestSeries: vi.fn(async () => {}),
}));

vi.mock("../src/utils/liveTestStorage", () => ({
  fetchLiveTests: async () => [LIVE_TEST],
  saveLiveTest: svc.saveLiveTest,
  deleteLiveTest: svc.deleteLiveTest,
  fetchLiveTestSubmissions: async () => [
    { submissionId: "sub-1", userId: "u1", userName: "Asha", testId: "test-1", testTitle: LIVE_TEST.title, score: 150, totalMarks: 200, correctCount: 10, wrongCount: 2, unattemptedCount: 0, accuracy: 83, timeSpentSeconds: 600, submittedAt: "2026-12-02T00:00:00.000Z", rank: 1 },
  ],
  hydrateLiveTestForAdmin: async (t: any) => t,
}));

vi.mock("../src/utils/pyqStorage", () => ({
  fetchPYQPapers: async () => [PYQ_PAPER],
  savePYQPaper: svc.savePYQPaper,
  deletePYQPaper: svc.deletePYQPaper,
}));

vi.mock("../src/utils/coachingHierarchyStorage", () => ({
  fetchCoachings: async () => [COACHING],
  fetchCoachingExams: async () => [EXAM],
  fetchCoachingTestSeries: async () => [SERIES],
  addCoaching: svc.addCoaching,
  updateCoaching: vi.fn(async () => {}),
  deleteCoaching: vi.fn(async () => ({ success: true, message: "ok" })),
  addCoachingExam: vi.fn(async (e: any) => ({ id: "exam-new", ...e })),
  updateCoachingExam: vi.fn(async () => {}),
  deleteCoachingExam: vi.fn(async () => ({ success: true, message: "ok" })),
  addCoachingTestSeries: vi.fn(async (s: any) => ({ id: "series-new", ...s })),
  updateCoachingTestSeries: svc.updateCoachingTestSeries,
  deleteCoachingTestSeries: vi.fn(async () => ({ success: true, message: "ok" })),
}));

vi.mock("../src/utils/categoryStorage", () => ({
  fetchExamCategories: async () => [{ id: "cat-1", name: "RAS Pre", hindiName: "" }],
}));

vi.mock("../src/utils/adminToast", () => ({
  triggerAdminToast: vi.fn(),
  triggerDatabaseSavedToast: vi.fn(),
}));

vi.mock("../src/utils/questionsStorage", () => ({
  deduplicateQuestions: (qs: any[]) => {
    const seen = new Set<string>();
    return qs.filter((q) => {
      const key = q.id || q.text;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  },
  loadUserQuestionsStore: () => ({ customQuestions: [], customChapters: [], customTopics: [], cloudCacheQuestions: [] }),
}));

const importModalProps = vi.hoisted(() => ({ html: null as any, ai: null as any }));

vi.mock("../src/components/AddQuestionsModal", () => ({ AddQuestionsModal: () => null }));
vi.mock("../src/components/AIImportModal", () => ({
  AIImportModal: (p: any) => {
    importModalProps.ai = p;
    return null;
  },
}));
vi.mock("../src/components/admin/HTMLImportMCQModal", () => ({
  HTMLImportMCQModal: (p: any) => {
    importModalProps.html = p;
    return null;
  },
}));
vi.mock("../src/components/admin/ExcelCsvQuestionImporter", () => ({ ExcelCsvQuestionImporter: () => null }));

function setInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = input instanceof HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const flush = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
};

describe("testManagementUtils", () => {
  it("moveQuestion swaps neighbours and guards bounds", () => {
    const qs = [Q1, Q2] as any[];
    expect(moveQuestion(qs, 0, 1).map((q) => q.id)).toEqual(["q2", "q1"]);
    expect(moveQuestion(qs, 0, -1)).toBe(qs);
    expect(moveQuestion(qs, 5, 1)).toBe(qs);
  });

  it("findDuplicateQuestionIds catches repeated ids and repeated text", () => {
    expect(findDuplicateQuestionIds([Q1, Q1] as any[])).toContain("q1");
    expect(findDuplicateQuestionIds([Q1, { ...Q2, text: Q1.text }] as any[])).toContain("q2");
    expect(findDuplicateQuestionIds([Q1, Q2] as any[])).toEqual([]);
  });

  it("validateTestDraft requires title and at least one valid question", () => {
    expect(validateTestDraft({ title: "", questions: [] }).length).toBeGreaterThanOrEqual(2);
    expect(validateTestDraft({ title: "T", questions: [Q1] })).toEqual([]);
    expect(validateTestDraft({ title: "T", questions: [{ ...Q1, options: ["only"], correctIndex: 5 }] as any[] }).length).toBeGreaterThan(0);
  });

  it("buildManualQuestion + validateQuestionDraft round-trip", () => {
    const q = buildManualQuestion({ text: "Sky colour?", options: ["Blue", "Green"], correctIndex: 0 });
    expect(validateQuestionDraft(q)).toBeNull();
    expect(validateQuestionDraft({ ...q, text: " " })).toBeTruthy();
  });

  it("cloneLiveTest copies as draft with zero attempts", () => {
    const copy = cloneLiveTest(LIVE_TEST, "test-copy");
    expect(copy.id).toBe("test-copy");
    expect(copy.status).toBe("draft");
    expect(copy.participantCount).toBe(0);
    expect(copy.title).toContain("(Copy)");
    expect(copy.questions).toHaveLength(2);
  });

  it("filterLiveTests + testBelongsToSeries (tag or series testIds)", () => {
    expect(filterLiveTests([LIVE_TEST], { query: "ras", status: "live" })).toHaveLength(1);
    expect(filterLiveTests([LIVE_TEST], { query: "ias", status: "all" })).toHaveLength(0);
    expect(testBelongsToSeries(LIVE_TEST, "series-1", ["test-1"])).toBe(true);
    expect(testBelongsToSeries({ ...LIVE_TEST, seriesId: "series-1" }, "series-1", [])).toBe(true);
    expect(testBelongsToSeries(LIVE_TEST, "other", [])).toBe(false);
  });
});

describe("AdminTestManagementSection", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  const superAdmin: any = { id: "admin-1", role: "super_admin", name: "Admin", email: "admin@disha.app" };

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

  const renderHub = async (profile: any = superAdmin) => {
    await act(async () => {
      root.render(<AdminTestManagementSection chapters={[]} subjects={[]} userProfile={profile} />);
    });
    await flush();
    await flush();
  };

  const clickByText = async (text: string, scope: ParentNode = container) => {
    const btn = Array.from(scope.querySelectorAll("button")).find((b) => b.textContent?.includes(text));
    expect(btn, `button "${text}"`).toBeTruthy();
    await act(async () => {
      btn!.click();
    });
    await flush();
  };

  const clickByLabel = async (label: string) => {
    const btn = Array.from(container.querySelectorAll("button")).find((b) => b.getAttribute("aria-label") === label);
    expect(btn, `button aria-label "${label}"`).toBeTruthy();
    await act(async () => {
      btn!.click();
    });
    await flush();
  };

  it("lists live tests with stats and status badge", async () => {
    await renderHub();
    expect(container.textContent).toContain("RAS Pre Mock 1");
    expect(container.textContent).toContain("42 Attempts");
    expect(container.textContent).toContain("2 Qs");
  });

  it("edits a test: adds a single question and saves with 3 questions", async () => {
    await renderHub();
    await clickByLabel("Edit RAS Pre Mock 1");
    expect(container.textContent).toContain("Edit Live Test");
    // Upload options visible inside the test editor question manager.
    expect(container.textContent).toContain("Excel/CSV");
    expect(container.textContent).toContain("AI Import");

    await clickByText("Single");
    const textArea = container.querySelector('textarea[aria-label="Question text"]') as HTMLTextAreaElement;
    expect(textArea, "manual question textarea").toBeTruthy();
    await act(async () => {
      setInputValue(textArea, "Taj Mahal is in which city?");
    });
    const optInputs = Array.from(container.querySelectorAll("input")).filter((i) => (i.placeholder || "").startsWith("Option "));
    expect(optInputs.length).toBeGreaterThanOrEqual(4);
    await act(async () => {
      setInputValue(optInputs[0], "Agra");
      setInputValue(optInputs[1], "Jaipur");
    });
    await flush();
    await clickByText("Add Question");
    expect(container.textContent).toContain("Questions (3)");

    await clickByText("Save Changes");
    expect(svc.saveLiveTest).toHaveBeenCalled();
    const saved = svc.saveLiveTest.mock.calls.at(-1)[0];
    expect(saved.title).toBe("RAS Pre Mock 1");
    expect(saved.questions).toHaveLength(3);
    expect(saved.questions[2].text).toContain("Taj Mahal");
  });

  it("duplicates a live test as a draft copy", async () => {
    await renderHub();
    await clickByLabel("Duplicate RAS Pre Mock 1");
    expect(svc.saveLiveTest).toHaveBeenCalled();
    const saved = svc.saveLiveTest.mock.calls.at(-1)[0];
    expect(saved.title).toContain("(Copy)");
    expect(saved.status).toBe("draft");
  });

  it("deletes a live test after confirmation", async () => {
    await renderHub();
    await clickByLabel("Delete RAS Pre Mock 1");
    await flush();
    // ConfirmDialog may portal to body — search the whole document.
    const confirmBtn = Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Delete");
    expect(confirmBtn, "confirm delete button").toBeTruthy();
    await act(async () => {
      confirmBtn!.click();
    });
    await flush();
    expect(svc.deleteLiveTest).toHaveBeenCalledWith("test-1");
  });

  it("shows results drawer with submissions", async () => {
    await renderHub();
    await clickByText("Results");
    await flush();
    expect(document.body.textContent).toContain("Asha");
    expect(document.body.textContent).toContain("150");
  });

  it("premium test series tab lists exams/series/groups with linked test and opens create-in-series editor", async () => {
    await renderHub();
    await clickByText("Premium Test Series");
    await flush();
    await flush();
    expect(container.textContent).toContain("Utkarsh Classes");
    await clickByText("Utkarsh Classes");
    await flush();
    expect(container.textContent).toContain("RAS Pre");
    await clickByText("RAS Pre");
    await flush();
    expect(container.textContent).toContain("RAS Pre 2026 Batch");
    await clickByText("RAS Pre 2026 Batch");
    await flush();
    // Linked via series testIds.
    expect(container.textContent).toContain("RAS Pre Mock 1");

    await clickByText("New Test");
    await flush();
    expect(container.textContent).toContain("Create Live Test");
    // Series select is preset to the series from the panel button.
    const selects = Array.from(container.querySelectorAll("select"));
    const preset = selects.some((s) => s.value === "series-1");
    expect(preset, "series select preset").toBe(true);
  });

  it("premium test series editor opens HTML/AI importers preset to the series/group", async () => {
    await renderHub();
    await clickByText("Premium Test Series");
    await flush();
    await flush();
    await clickByText("Utkarsh Classes");
    await flush();
    await clickByText("RAS Pre");
    await flush();
    await clickByText("RAS Pre 2026 Batch");
    await flush();
    await clickByText("New Test");
    await flush();
    expect(container.textContent).toContain("Create Live Test");

    await clickByText("HTML");
    await flush();
    expect(importModalProps.html, "html modal props").toBeTruthy();
    expect(importModalProps.html.initialTargetType).toBe("coaching_series");
    expect(importModalProps.html.initialCoachingId).toBe("coaching-1");
    expect(importModalProps.html.initialExamId).toBe("exam-1");
    expect(importModalProps.html.initialSeriesId).toBe("series-1");
    expect(importModalProps.html.initialCoachingTestId).toBe("current_form");

    await clickByText("AI Import");
    await flush();
    expect(importModalProps.ai, "ai modal props").toBeTruthy();
    expect(importModalProps.ai.initialDestination).toBe("coaching");
    expect(importModalProps.ai.initialSeriesId).toBe("series-1");
    expect(importModalProps.ai.initialCoachingTestId).toBe("current_form");
  });

  it("direct test creation under Level 2 presets examId without seriesId and opens Premium Test Series importers", async () => {
    await renderHub();
    await clickByText("Premium Test Series");
    await flush();
    await flush();
    await clickByText("Utkarsh Classes");
    await flush();
    await clickByText("RAS Pre");
    await flush();
    // Click header "New Test" directly under RAS Pre (not "New Test Name Series")
    const newTestBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => (b.textContent || "").trim() === "New Test"
    )!;
    expect(newTestBtn, "exact New Test button").toBeTruthy();
    await act(async () => { newTestBtn.click(); });
    await flush();
    expect(container.textContent).toContain("Create Live Test");

    await clickByText("HTML");
    await flush();
    expect(importModalProps.html.initialTargetType).toBe("coaching_series");
    expect(importModalProps.html.initialCoachingId).toBe("coaching-1");
    expect(importModalProps.html.initialExamId).toBe("exam-1");
    expect(importModalProps.html.initialSeriesId).toBeUndefined();
  });

  it("standalone live test editor opens importers on live destination (not coaching)", async () => {
    await renderHub();
    await clickByLabel("Edit RAS Pre Mock 1");
    await flush();
    await clickByText("HTML");
    await flush();
    expect(importModalProps.html.initialTargetType).toBe("live_test");
    expect(importModalProps.html.initialSeriesId).toBeUndefined();
    await clickByText("AI Import");
    await flush();
    expect(importModalProps.ai.initialDestination).toBe("live");
  });

  it("hides create/edit/delete actions without tests permission (student role)", async () => {
    await renderHub({ id: "stu-1", role: "student", name: "Student", email: "s@app" });
    expect(container.textContent).toContain("RAS Pre Mock 1");
    const editBtn = Array.from(container.querySelectorAll("button")).find((b) => b.getAttribute("aria-label") === "Edit RAS Pre Mock 1");
    expect(editBtn).toBeFalsy();
    const deleteBtn = Array.from(container.querySelectorAll("button")).find((b) => b.getAttribute("aria-label") === "Delete RAS Pre Mock 1");
    expect(deleteBtn).toBeFalsy();
  });
});
