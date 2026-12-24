// @vitest-environment jsdom
// Coaching Institute Test Series as an import destination:
// HTML Import + AI Import must offer Coaching -> Exam -> Series -> Test
// (existing test merge, new test creation, and editor-draft mode) and save
// live tests with coaching tags. Patterns mirror subtopics-importers tests.
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { HTMLImportMCQModal } from "../src/components/admin/HTMLImportMCQModal";
import { AIImportModal } from "../src/components/AIImportModal";
import type { Chapter, Subject, UserQuestionsStore } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const commitQuestionsMock = vi.fn().mockResolvedValue({
  success: true,
  committedCount: 1,
  skippedCount: 0,
  failedCount: 0,
  batchId: "batch_test_1",
  cloudSynced: false,
  message: "Saved locally",
  failedQuestionIds: [],
  skippedQuestionIds: [],
  batchErrors: [],
});

const saveLiveTestMock = vi.fn().mockResolvedValue([{ id: "lt_c1" }]);
const updateExamMock = vi.fn().mockResolvedValue(undefined);
const updateSeriesMock = vi.fn().mockResolvedValue(undefined);

const EXISTING_Q: any = {
  id: "q_existing",
  topicId: "top1",
  chapterId: "ch1",
  text: "Existing coaching question?",
  options: ["A", "B", "C", "D"],
  correctIndex: 0,
  explanation: "",
};

const COACHING_TEST: any = {
  id: "lt_c1",
  title: "Coaching Mock 1",
  examCategory: "RAS Pre",
  status: "draft",
  durationMinutes: 120,
  totalMarks: 200,
  marksPerQuestion: 2,
  negativeMarking: 0.66,
  questionCount: 1,
  questions: [EXISTING_Q],
  coachingId: "coaching-1",
  examId: "exam-1",
  seriesId: "series-1",
  participantCount: 0,
  createdAt: "2026-12-01T00:00:00.000Z",
};

vi.mock("motion/react", () => {
  const motionCache = new Map<string, any>();
  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
    motion: new Proxy(
      {},
      {
        get: (_target, prop: string) => {
          if (!motionCache.has(prop)) {
            motionCache.set(
              prop,
              React.forwardRef(({ children, initial: _i, animate: _a, exit: _e, transition: _t, ...rest }: any, ref) =>
                React.createElement(prop, { ...rest, ref }, children)
              )
            );
          }
          return motionCache.get(prop);
        },
      }
    ),
  };
});

vi.mock("../src/utils/userProfileStorage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/utils/userProfileStorage")>();
  return {
    ...actual,
    isUserAdmin: vi.fn().mockReturnValue(true),
    loadUserProfile: vi.fn().mockReturnValue({ name: "Admin", email: "admin@disha.test", role: "admin", isAdmin: true }),
  };
});

vi.mock("../src/utils/adminToast", () => ({
  triggerAdminToast: vi.fn(),
  triggerDatabaseSavedToast: vi.fn(),
  showAppToast: vi.fn(),
  showAdminToast: vi.fn(),
}));

vi.mock("../src/lib/mcqImport/commit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/mcqImport/commit")>();
  return { ...actual, commitQuestions: (...args: any[]) => commitQuestionsMock(...args) };
});

vi.mock("../src/utils/pyqStorage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/utils/pyqStorage")>();
  return {
    ...actual,
    loadLocalPYQPapers: vi.fn().mockReturnValue([]),
    fetchPYQPapers: vi.fn().mockResolvedValue([]),
    savePYQPaper: vi.fn().mockResolvedValue([]),
  };
});

vi.mock("../src/utils/liveTestStorage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/utils/liveTestStorage")>();
  return {
    ...actual,
    loadLocalLiveTests: vi.fn(() => [COACHING_TEST]),
    fetchLiveTests: vi.fn(() => Promise.resolve([COACHING_TEST])),
    saveLiveTest: (...args: any[]) => saveLiveTestMock(...args),
  };
});

vi.mock("../src/utils/coachingHierarchyStorage", () => ({
  fetchCoachings: vi.fn().mockResolvedValue([
    { id: "coaching-1", name: "Utkarsh Classes", isActive: true, order: 0, createdAt: "", updatedAt: "" },
  ]),
  fetchCoachingExams: vi.fn().mockResolvedValue([
    { id: "exam-1", coachingId: "coaching-1", examName: "RAS Pre", isActive: true, order: 0, createdAt: "", updatedAt: "" },
  ]),
  fetchCoachingTestSeries: vi.fn().mockResolvedValue([
    { id: "series-1", coachingId: "coaching-1", examId: "exam-1", seriesName: "RAS Pre 2026 Batch", testIds: ["lt_c1"], isActive: true, order: 0, createdAt: "", updatedAt: "" },
  ]),
  updateCoachingTestSeries: (...args: any[]) => updateSeriesMock(...args),
  addCoaching: vi.fn().mockResolvedValue({ id: "c-new" }),
  updateCoaching: vi.fn().mockResolvedValue(undefined),
  deleteCoaching: vi.fn().mockResolvedValue({ success: true, message: "ok" }),
  addCoachingExam: vi.fn().mockResolvedValue({ id: "e-new" }),
  updateCoachingExam: (...args: any[]) => updateExamMock(...args),
  deleteCoachingExam: vi.fn().mockResolvedValue({ success: true, message: "ok" }),
  addCoachingTestSeries: vi.fn().mockResolvedValue({ id: "s-new" }),
  deleteCoachingTestSeries: vi.fn().mockResolvedValue({ success: true, message: "ok" }),
  subscribeToCoachings: vi.fn(() => () => {}),
  subscribeToCoachingExams: vi.fn(() => () => {}),
  subscribeToCoachingTestSeries: vi.fn(() => () => {}),
}));

vi.mock("../src/utils/categoryStorage", () => ({
  fetchExamCategories: vi.fn().mockResolvedValue([{ id: "cat-1", name: "RAS Pre", hindiName: "" }]),
}));

vi.mock("../src/utils/supabaseSyncService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/utils/supabaseSyncService")>();
  return {
    ...actual,
    saveSubTopicToSupabase: vi.fn().mockResolvedValue({ success: true, cloudSynced: false, message: "Saved locally" }),
    saveTopicToSupabase: vi.fn().mockResolvedValue({ success: true, cloudSynced: false, message: "Saved locally" }),
    saveChapterToSupabase: vi.fn().mockResolvedValue({ success: true, cloudSynced: false, message: "Saved locally" }),
    saveSubjectToSupabase: vi.fn().mockResolvedValue({ success: true, cloudSynced: false, message: "Saved locally" }),
    fetchQuestionsByTopic: vi.fn().mockResolvedValue([]),
    fetchSubTopicsFromSupabase: vi.fn().mockResolvedValue([]),
    fetchSubjects: vi.fn().mockResolvedValue([]),
    fetchChapters: vi.fn().mockResolvedValue([]),
    fetchTopics: vi.fn().mockResolvedValue([]),
  };
});

const subjects: Subject[] = [{ id: "sub_hist", name: "Rajasthan History", hindiName: "राजस्थान इतिहास" }];
const chapters: Chapter[] = [
  {
    id: "ch_raj",
    subjectId: "sub_hist",
    number: 1,
    title: "Rajvansh",
    hindiTitle: "राजवंश",
    topics: [
      { id: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist", number: 1, title: "Chauhan", hindiTitle: "चौहान", subTopics: [], questions: [] },
    ],
  },
];

const SAMPLE_HTML = `
  <div class="question">
    <p>Q1. Where is Taragarh Fort located?</p>
    <ul><li>A) Ajmer</li><li>B) Jaipur</li><li>C) Udaipur</li><li>D) Kota</li></ul>
    <p>Answer: A</p>
    <p>Explanation: Taragarh Fort is in Ajmer.</p>
  </div>
`;

const flush = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });
};

function setValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

describe("Coaching Series import destinations (HTML + AI)", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    vi.clearAllMocks();
    saveLiveTestMock.mockResolvedValue([COACHING_TEST]);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const clickButton = async (text: string) => {
    const btn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes(text));
    expect(btn, `button "${text}"`).toBeTruthy();
    await act(async () => {
      btn!.click();
    });
    await flush();
  };

  const parseSampleHtml = async () => {
    await clickButton("Paste HTML Source");
    const textarea = Array.from(container.querySelectorAll("textarea")).find((t) => t.placeholder?.includes("HTML")) as HTMLTextAreaElement;
    const target = textarea || (container.querySelector("textarea") as HTMLTextAreaElement);
    expect(target, "html textarea").toBeTruthy();
    await act(async () => {
      setValue(target, SAMPLE_HTML);
    });
    await clickButton("Parse HTML Questions");
  };

  it("HTML import: coaching_series destination merges MCQs into existing series test with tags", async () => {
    const onImportToCoachingSeries = vi.fn();
    await act(async () => {
      root.render(
        <HTMLImportMCQModal
          isOpen={true}
          onClose={vi.fn()}
          subjects={subjects}
          chapters={chapters}
          initialTargetType="coaching_series"
          initialCoachingId="coaching-1"
          initialExamId="exam-1"
          initialSeriesId="series-1"
          initialCoachingTestId="lt_c1"
          onImportQuestions={vi.fn()}
          onImportToCoachingSeries={onImportToCoachingSeries}
        />
      );
    });
    await flush();
    await flush();

    // Destination tab + cascade preset present
    expect(container.textContent).toContain("Premium Test Series");
    const seriesSelect = Array.from(container.querySelectorAll("select")).find(
      (s) => s.getAttribute("aria-label") === "Test name series"
    ) as HTMLSelectElement;
    expect(seriesSelect, "series select").toBeTruthy();
    expect(seriesSelect.value).toBe("series-1");

    await parseSampleHtml();
    await clickButton("Import 1 Question");
    await clickButton("Yes, Import Now");
    await flush();

    expect(saveLiveTestMock).toHaveBeenCalledTimes(1);
    const saved = saveLiveTestMock.mock.calls[0][0];
    expect(saved.id).toBe("lt_c1");
    expect(saved.coachingId).toBe("coaching-1");
    expect(saved.examId).toBe("exam-1");
    expect(saved.seriesId).toBe("series-1");
    expect(saved.questionCount).toBe(2);
    expect(saved.questions.some((q: any) => (q.text || "").includes("Taragarh"))).toBe(true);
    expect(onImportToCoachingSeries).toHaveBeenCalled();
  });

  it("HTML import: auto-switches to Create New Test when 0 direct tests exist and optional Test Name Series is None", async () => {
    await act(async () => {
      root.render(
        <HTMLImportMCQModal
          isOpen={true}
          onClose={vi.fn()}
          subjects={subjects}
          chapters={chapters}
          initialTargetType="coaching_series"
          initialCoachingId="coaching-1"
          initialExamId="exam-1"
          onImportQuestions={vi.fn()}
        />
      );
    });
    await flush();
    await flush();

    const seriesSelect = Array.from(container.querySelectorAll("select")).find(
      (s) => s.getAttribute("aria-label") === "Test name series"
    ) as HTMLSelectElement;
    expect(seriesSelect, "optional series select").toBeTruthy();
    expect(seriesSelect.value).toBe("");

    // Because exam-1 has 0 direct tests, modal must auto-switch to "Create New Test"
    // and disable "Add to Existing Test (0)" so the user never hits "Save Failed".
    const existingRadio = Array.from(container.querySelectorAll("label")).find((l) =>
      l.textContent?.includes("Add to Existing Test")
    )?.querySelector("input[type=radio]") as HTMLInputElement;
    const createNewRadio = Array.from(container.querySelectorAll("label")).find((l) =>
      l.textContent?.includes("Create New Test")
    )?.querySelector("input[type=radio]") as HTMLInputElement;
    expect(existingRadio.disabled).toBe(true);
    expect(createNewRadio.checked).toBe(true);
    expect(container.textContent).toContain("New Test Title (optional)");
    expect(container.textContent).not.toContain("New Test Title *");
    expect(container.textContent).toContain("No direct tests here yet");

    // Import directly without manually toggling any radio or selecting optional Test Name Series.
    await parseSampleHtml();
    await clickButton("Import 1 Question");
    await clickButton("Yes, Import Now");
    await flush();

    expect(saveLiveTestMock).toHaveBeenCalledTimes(1);
    const saved = saveLiveTestMock.mock.calls[0][0];
    expect(saved.coachingId).toBe("coaching-1");
    expect(saved.examId).toBe("exam-1");
    expect(saved.seriesId).toBeUndefined();
    expect(saved.status).toBe("live");
    expect(updateExamMock).toHaveBeenCalledWith(
      "exam-1",
      expect.objectContaining({ directTestIds: expect.arrayContaining([saved.id]) })
    );
    expect(updateSeriesMock).not.toHaveBeenCalled();
  });

  it("HTML import: current_form draft hands questions back without direct saveLiveTest", async () => {
    const onImportToCoachingSeries = vi.fn();
    await act(async () => {
      root.render(
        <HTMLImportMCQModal
          isOpen={true}
          onClose={vi.fn()}
          subjects={subjects}
          chapters={chapters}
          initialTargetType="coaching_series"
          initialCoachingId="coaching-1"
          initialExamId="exam-1"
          initialSeriesId="series-1"
          initialCoachingTestId="current_form"
          onImportQuestions={vi.fn()}
          onImportToCoachingSeries={onImportToCoachingSeries}
        />
      );
    });
    await flush();
    await parseSampleHtml();
    await clickButton("Import 1 Question");
    await clickButton("Yes, Import Now");
    await flush();

    expect(saveLiveTestMock).not.toHaveBeenCalled();
    expect(onImportToCoachingSeries).toHaveBeenCalledWith(expect.anything(), "current_form");
    const handed = onImportToCoachingSeries.mock.calls[0][0] as any[];
    expect(handed.some((q) => (q.text || "").includes("Taragarh"))).toBe(true);
  });

  it("AI import: coaching destination presets cascade and saves manual MCQ into series test with tags", async () => {
    const store: UserQuestionsStore = {
      customSubjects: subjects,
      customChapters: chapters,
      customTopics: [],
      customQuestions: [],
      deletedQuestionIds: [],
    } as any;
    const onImportToCoachingSeries = vi.fn();

    await act(async () => {
      root.render(
        <AIImportModal
          isOpen={true}
          onClose={vi.fn()}
          questionsStore={store}
          subjects={subjects}
          chapters={chapters}
          onImportQuestions={vi.fn()}
          initialDestination="coaching"
          initialCoachingId="coaching-1"
          initialExamId="exam-1"
          initialSeriesId="series-1"
          initialCoachingTestId="lt_c1"
          onImportToCoachingSeries={onImportToCoachingSeries}
        />
      );
    });
    await flush();
    await flush();

    expect(container.textContent).toContain("Premium Test Series");
    const seriesSelect = Array.from(container.querySelectorAll("select")).find(
      (s) => s.getAttribute("aria-label") === "Test name series"
    ) as HTMLSelectElement;
    expect(seriesSelect, "AI series select").toBeTruthy();
    expect(seriesSelect.value).toBe("series-1");

    await clickButton("4. Manual Add");
    const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
    expect(textarea, "manual question textarea").toBeTruthy();
    await act(async () => {
      setValue(textarea, "AI Coaching Question One?");
    });
    const optInputs = Array.from(container.querySelectorAll("input")).filter((i) =>
      (i.placeholder || "").startsWith("Option ")
    ) as HTMLInputElement[];
    expect(optInputs.length).toBeGreaterThanOrEqual(4);
    await act(async () => {
      optInputs.forEach((inp, i) => setValue(inp, `Opt ${i + 1}`));
    });
    await flush();

    await clickButton("Preview & Add Question");
    await clickButton("Save 1 Questions to Database");
    await flush();
    await flush();

    expect(saveLiveTestMock).toHaveBeenCalled();
    const saved = saveLiveTestMock.mock.calls.at(-1)[0];
    expect(saved.id).toBe("lt_c1");
    expect(saved.coachingId).toBe("coaching-1");
    expect(saved.examId).toBe("exam-1");
    expect(saved.seriesId).toBe("series-1");
    expect(saved.questions.some((q: any) => (q.text || "").includes("AI Coaching Question One"))).toBe(true);
    // Standalone destination does not commit to the question bank.
    expect(commitQuestionsMock).not.toHaveBeenCalled();
    expect(onImportToCoachingSeries).toHaveBeenCalled();
  });

  it("AI import: auto-switches to Create New Test when 0 direct tests exist and optional Test Name Series is None", async () => {
    const store: UserQuestionsStore = {
      customSubjects: subjects,
      customChapters: chapters,
      customTopics: [],
      customQuestions: [],
      deletedQuestionIds: [],
    } as any;

    await act(async () => {
      root.render(
        <AIImportModal
          isOpen={true}
          onClose={vi.fn()}
          questionsStore={store}
          subjects={subjects}
          chapters={chapters}
          onImportQuestions={vi.fn()}
          initialDestination="coaching"
          initialCoachingId="coaching-1"
          initialExamId="exam-1"
        />
      );
    });
    await flush();
    await flush();

    const existingRadio = Array.from(container.querySelectorAll("label")).find((l) =>
      l.textContent?.includes("Add to Existing Test")
    )?.querySelector("input[type=radio]") as HTMLInputElement;
    const createNewRadio = Array.from(container.querySelectorAll("label")).find((l) =>
      l.textContent?.includes("Create New Test")
    )?.querySelector("input[type=radio]") as HTMLInputElement;
    expect(existingRadio.disabled).toBe(true);
    expect(createNewRadio.checked).toBe(true);
    expect(container.textContent).toContain("New Test Title (optional)");
    expect(container.textContent).toContain("No direct tests here yet");
  });
});
