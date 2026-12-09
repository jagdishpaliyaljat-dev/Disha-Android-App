// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  ExcelCsvQuestionImporter,
  resolveSubTopicFromRow,
} from "../src/components/admin/ExcelCsvQuestionImporter";
import { AddQuestionsModal } from "../src/components/AddQuestionsModal";
import { HTMLImportMCQModal } from "../src/components/admin/HTMLImportMCQModal";
import { AIImportModal } from "../src/components/AIImportModal";
import {
  MoveQuestionsDialog,
  EditQuestionDialog,
} from "../src/components/ManageQuestionsDialogs";
import { ManageQuestionsModal } from "../src/components/ManageQuestionsModal";
import {
  bulkMoveQuestions,
  editQuestionInStore,
} from "../src/utils/questionsStorage";
import type { Chapter, Question, Subject, Topic, UserQuestionsStore } from "../src/types";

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

const saveSubTopicToSupabaseMock = vi.fn().mockResolvedValue({
  success: true,
  cloudSynced: false,
  message: "Saved locally",
});

const savePYQPaperMock = vi.fn().mockResolvedValue({ success: true });
const saveLiveTestMock = vi.fn().mockResolvedValue({ success: true });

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
    loadUserProfile: vi.fn().mockReturnValue({
      name: "Admin Test",
      email: "admin@disha.test",
      role: "admin",
      isAdmin: true,
    }),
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
  return {
    ...actual,
    commitQuestions: (...args: any[]) => commitQuestionsMock(...args),
  };
});

vi.mock("../src/utils/pyqStorage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/utils/pyqStorage")>();
  return {
    ...actual,
    loadLocalPYQPapers: vi.fn().mockReturnValue([]),
    fetchPYQPapers: vi.fn().mockResolvedValue([]),
    savePYQPaper: (...args: any[]) => savePYQPaperMock(...args),
  };
});

vi.mock("../src/utils/liveTestStorage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/utils/liveTestStorage")>();
  const sampleLiveTest = {
    id: "lt_1",
    title: "Mock Live Test 1",
    examCategory: "RAS",
    status: "live",
    durationMinutes: 60,
    totalMarks: 100,
    marksPerQuestion: 2,
    negativeMarking: 0.66,
    questionCount: 0,
    questions: [],
  };
  return {
    ...actual,
    loadLocalLiveTests: vi.fn().mockReturnValue([sampleLiveTest]),
    fetchLiveTests: vi.fn().mockResolvedValue([sampleLiveTest]),
    saveLiveTest: (...args: any[]) => saveLiveTestMock(...args),
  };
});

vi.mock("../src/utils/supabaseSyncService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/utils/supabaseSyncService")>();
  return {
    ...actual,
    saveSubTopicToSupabase: (...args: any[]) => saveSubTopicToSupabaseMock(...args),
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

const subjects: Subject[] = [
  { id: "sub_hist", name: "Rajasthan History", hindiName: "राजस्थान इतिहास" },
];

const makeSampleChapters = (): Chapter[] => [
  {
    id: "ch_raj",
    subjectId: "sub_hist",
    number: 1,
    title: "Rajvansh",
    hindiTitle: "राजवंश",
    topics: [
      {
        id: "top_chauhan",
        chapterId: "ch_raj",
        subjectId: "sub_hist",
        number: 1,
        title: "Chauhan",
        hindiTitle: "चौहान",
        subTopics: [
          {
            id: "st_rpsc",
            topicId: "top_chauhan",
            chapterId: "ch_raj",
            subjectId: "sub_hist",
            number: 1,
            title: "RPSC PYQ",
            hindiTitle: "RPSC PYQ",
            questions: [],
          },
          {
            id: "st_rssb",
            topicId: "top_chauhan",
            chapterId: "ch_raj",
            subjectId: "sub_hist",
            number: 2,
            title: "RSSB PYQ",
            hindiTitle: "RSSB PYQ",
            questions: [],
          },
        ],
        questions: [
          {
            id: "q_1",
            subjectId: "sub_hist",
            chapterId: "ch_raj",
            topicId: "top_chauhan",
            subtopicId: "st_rpsc",
            text: "Ajmer Chauhan Question",
            options: ["A1", "B1", "C1", "D1"],
            correctIndex: 0,
            explanation: "Exp 1",
            isUserAdded: true,
          },
          {
            id: "q_2",
            subjectId: "sub_hist",
            chapterId: "ch_raj",
            topicId: "top_chauhan",
            subtopicId: "st_rssb",
            text: "RSSB Chauhan Question",
            options: ["A2", "B2", "C2", "D2"],
            correctIndex: 1,
            explanation: "Exp 2",
            isUserAdded: true,
          },
          {
            id: "q_3",
            subjectId: "sub_hist",
            chapterId: "ch_raj",
            topicId: "top_chauhan",
            text: "General Unassigned Question",
            options: ["A3", "B3", "C3", "D3"],
            correctIndex: 2,
            explanation: "Exp 3",
          },
        ],
      },
      {
        id: "top_mewar",
        chapterId: "ch_raj",
        subjectId: "sub_hist",
        number: 2,
        title: "Mewar",
        hindiTitle: "मेवाड़",
        subTopics: [],
        questions: [],
      },
    ],
  },
];

let mountedContainer: HTMLDivElement | null = null;
let mountedRoot: ReactDOM.Root | null = null;

function renderElement(el: React.ReactElement) {
  mountedContainer = document.createElement("div");
  document.body.appendChild(mountedContainer);
  mountedRoot = ReactDOM.createRoot(mountedContainer);
  act(() => {
    mountedRoot!.render(el);
  });
  return mountedContainer;
}

afterEach(() => {
  if (mountedRoot) {
    act(() => {
      mountedRoot!.unmount();
    });
    mountedRoot = null;
  }
  if (mountedContainer && mountedContainer.parentNode) {
    mountedContainer.parentNode.removeChild(mountedContainer);
    mountedContainer = null;
  }
  vi.clearAllMocks();
});

describe("Importers & Question Bank Sub-Topic Assignment", () => {
  it("matches existing Sub-Topic case-insensitively from CSV subtopic text or returns null when blank", () => {
    const topic: Topic = {
      id: "top_chauhan",
      chapterId: "ch_raj",
      title: "Chauhan",
      hindiTitle: "चौहान",
      questions: [],
      subTopics: [
        { id: "st_rpsc", topicId: "top_chauhan", chapterId: "ch_raj", title: "RPSC PYQ", hindiTitle: "RPSC PYQ", questions: [] },
      ],
    };
    expect(resolveSubTopicFromRow(topic, "rpsc pyq")?.id).toBe("st_rpsc");
    expect(resolveSubTopicFromRow(topic, "")).toBeNull();
    expect(resolveSubTopicFromRow(topic, "unknown")).toBeNull();
  });

  it("bulkMoveQuestions updates and clears subtopicId across customQuestions, cloudCacheQuestions, and editedQuestions", () => {
    const q1: Question = {
      id: "q_1",
      subjectId: "sub_hist",
      chapterId: "ch_raj",
      topicId: "top_chauhan",
      subtopicId: "st_rpsc",
      text: "Who founded Ajmer?",
      options: ["Ajayraj", "Arnoraj", "Vigraharaj", "Prithviraj"],
      correctIndex: 0,
      explanation: "Ajayraj",
    };
    const store: UserQuestionsStore = {
      customQuestions: [{ ...q1 }],
      cloudCacheQuestions: [{ ...q1 }],
      editedQuestions: { q_1: { ...q1 } },
      deletedQuestionIds: [],
    };
    const qMap = { q_1: q1 };

    // 1. Move to another Sub-Topic within same Topic
    const movedToSub = bulkMoveQuestions(store, ["q_1"], "ch_raj", "top_chauhan", qMap, "sub_hist", "st_rssb");
    expect(movedToSub.customQuestions?.[0].subtopicId).toBe("st_rssb");
    expect(movedToSub.cloudCacheQuestions?.[0].subtopicId).toBe("st_rssb");
    expect(movedToSub.editedQuestions?.q_1.subtopicId).toBe("st_rssb");

    // 2. Move across Topics without Sub-Topic -> clears stale subtopicId
    const movedAcross = bulkMoveQuestions(movedToSub, ["q_1"], "ch_raj", "top_mewar", qMap, "sub_hist", null);
    expect(movedAcross.customQuestions?.[0].topicId).toBe("top_mewar");
    expect(movedAcross.customQuestions?.[0].subtopicId).toBeUndefined();
    expect(movedAcross.cloudCacheQuestions?.[0].subtopicId).toBeUndefined();
    expect(movedAcross.editedQuestions?.q_1.subtopicId).toBeUndefined();
  });

  it("editQuestionInStore sets or clears subtopicId cleanly without retaining stale value", () => {
    const q1: Question = {
      id: "q_1",
      chapterId: "ch_raj",
      topicId: "top_chauhan",
      subtopicId: "st_rpsc",
      text: "Q1",
      options: ["A", "B", "C", "D"],
      correctIndex: 0,
      explanation: "",
    };
    const store: UserQuestionsStore = {
      customQuestions: [{ ...q1 }],
      cloudCacheQuestions: [{ ...q1 }],
      editedQuestions: {},
      deletedQuestionIds: [],
    };
    const cleared = editQuestionInStore(store, { ...q1, subtopicId: undefined });
    expect(cleared.customQuestions?.[0].subtopicId).toBeUndefined();
    expect(cleared.cloudCacheQuestions?.[0].subtopicId).toBeUndefined();
    expect(cleared.editedQuestions?.q_1.subtopicId).toBeUndefined();
  });

  it("MoveQuestionsDialog permits moving between Sub-Topics of the same Topic and passes targetSubTopicId", () => {
    const chapters = makeSampleChapters();
    const onConfirmMove = vi.fn();

    const container = renderElement(
      React.createElement(MoveQuestionsDialog, {
        questionCount: 1,
        currentChapterTitle: "Rajvansh",
        currentTopicTitle: "Chauhan",
        currentSubTopicTitle: "RPSC PYQ",
        currentChapterId: "ch_raj",
        currentTopicId: "top_chauhan",
        currentSubTopicId: "st_rpsc",
        chapters,
        onConfirmMove,
        onCancel: vi.fn(),
      })
    );

    const subTopicSelect = container.querySelector('select[aria-label="Target Sub-Topic"]') as HTMLSelectElement;
    expect(subTopicSelect).not.toBeNull();
    expect(subTopicSelect.value).toBe("st_rssb");

    const confirmBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Confirm Move")
    ) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(false);

    act(() => {
      confirmBtn.click();
    });

    expect(onConfirmMove).toHaveBeenCalledWith("ch_raj", "top_chauhan", "st_rssb");
  });

  it("EditQuestionDialog renders Sub-Topic dropdown and persists changed or cleared subtopicId", () => {
    const chapters = makeSampleChapters();
    const q = chapters[0].topics[0].questions[0];
    const onSave = vi.fn();

    const container = renderElement(
      React.createElement(EditQuestionDialog, {
        question: q,
        chapters,
        onSave,
        onCancel: vi.fn(),
      })
    );

    const subSelect = container.querySelector('select[aria-label="Edit Question Sub-Topic"]') as HTMLSelectElement;
    expect(subSelect).not.toBeNull();
    expect(subSelect.value).toBe("st_rpsc");

    act(() => {
      subSelect.value = "st_rssb";
      subSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const saveBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Save Changes")
    ) as HTMLButtonElement;
    act(() => {
      saveBtn.click();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].subtopicId).toBe("st_rssb");
  });

  it("ManageQuestionsModal filters questions inside Topic view by Sub-Topic pill and Unassigned", () => {
    const chapters = makeSampleChapters();
    const container = renderElement(
      React.createElement(ManageQuestionsModal, {
        chapters,
        onClose: vi.fn(),
        onEditQuestion: vi.fn(),
        onDeleteQuestion: vi.fn(),
        onBulkDeleteQuestions: vi.fn(),
        onBulkMoveQuestions: vi.fn(),
      })
    );

    // Click on Chauhan topic row
    const chauhanBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Chauhan")
    ) as HTMLButtonElement;
    act(() => {
      chauhanBtn.click();
    });

    expect(container.textContent).toContain("All Sub-Topics (3)");
    expect(container.textContent).toContain("RPSC PYQ (1)");
    expect(container.textContent).toContain("RSSB PYQ (1)");
    expect(container.textContent).toContain("Unassigned (1)");

    // Filter to RPSC PYQ
    const rpscPill = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("RPSC PYQ (1)")
    ) as HTMLButtonElement;
    act(() => {
      rpscPill.click();
    });

    expect(container.textContent).toContain("Filtered MCQs: 1");
    expect(container.textContent).toContain("Ajmer Chauhan Question");
    expect(container.textContent).not.toContain("RSSB Chauhan Question");

    // Filter to Unassigned
    const unassignedPill = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Unassigned (1)")
    ) as HTMLButtonElement;
    act(() => {
      unassignedPill.click();
    });

    expect(container.textContent).toContain("Filtered MCQs: 1");
    expect(container.textContent).toContain("General Unassigned Question");
  });

  it("ExcelCsvQuestionImporter parses optional subtopic column and assigns subtopicId on commit", () => {
    const chapters = makeSampleChapters();
    const onImportQuestions = vi.fn();

    const container = renderElement(
      React.createElement(ExcelCsvQuestionImporter, {
        subjects,
        chapters,
        initialSubjectId: "sub_hist",
        initialChapterId: "ch_raj",
        initialTopicId: "top_chauhan",
        onClose: vi.fn(),
        onImportQuestions,
      })
    );

    // Switch to Paste Table Text mode
    const pasteModeBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Paste Table Text")
    ) as HTMLButtonElement;
    act(() => {
      pasteModeBtn.click();
    });

    const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
    const csvPayload = [
      "Question,Option A,Option B,Option C,Option D,Answer,Explanation,Sub-Topic",
      '"Q with CSV subtopic","A1","B1","C1","D1","A","Exp 1","rpsc pyq"',
      '"Q blank subtopic","A2","B2","C2","D2","B","Exp 2",""',
    ].join("\n");

    act(() => {
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      nativeSetter.call(textarea, csvPayload);
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const processBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Process Pasted Data")
    ) as HTMLButtonElement;
    act(() => {
      processBtn.click();
    });

    const importBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Import 2 MCQs")
    ) as HTMLButtonElement;
    expect(importBtn).toBeDefined();

    act(() => {
      importBtn.click();
    });

    expect(onImportQuestions).toHaveBeenCalledTimes(1);
    const imported: Question[] = onImportQuestions.mock.calls[0][0];
    expect(imported).toHaveLength(2);
    expect(imported[0].subtopicId).toBe("st_rpsc");
    expect(imported[1].subtopicId).toBeUndefined();
  });

  it("ExcelCsvQuestionImporter falls back to selected Sub-Topic dropdown when CSV subtopic cell is blank", () => {
    const chapters = makeSampleChapters();
    const onImportQuestions = vi.fn();

    const container = renderElement(
      React.createElement(ExcelCsvQuestionImporter, {
        subjects,
        chapters,
        initialSubjectId: "sub_hist",
        initialChapterId: "ch_raj",
        initialTopicId: "top_chauhan",
        initialSubTopicId: "st_rssb",
        onClose: vi.fn(),
        onImportQuestions,
      })
    );

    const pasteModeBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Paste Table Text")
    ) as HTMLButtonElement;
    act(() => {
      pasteModeBtn.click();
    });

    const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
    const csvPayload = [
      "Question,Option A,Option B,Option C,Option D,Answer,Explanation",
      '"Q fallback subtopic","A1","B1","C1","D1","A","Exp 1"',
    ].join("\n");

    act(() => {
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      nativeSetter.call(textarea, csvPayload);
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const processBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Process Pasted Data")
    ) as HTMLButtonElement;
    act(() => {
      processBtn.click();
    });

    const importBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Import 1 MCQs")
    ) as HTMLButtonElement;
    expect(importBtn).toBeDefined();

    act(() => {
      importBtn.click();
    });

    expect(onImportQuestions).toHaveBeenCalledTimes(1);
    const imported: Question[] = onImportQuestions.mock.calls[0][0];
    expect(imported).toHaveLength(1);
    expect(imported[0].subtopicId).toBe("st_rssb");
  });

  it("ExcelCsvQuestionImporter shows unmatched Sub-Topic warning and does NOT fall back to selectedSubTopicId for non-empty unrecognized CSV Sub-Topic", () => {
    const chapters = makeSampleChapters();
    const onImportQuestions = vi.fn();

    const container = renderElement(
      React.createElement(ExcelCsvQuestionImporter, {
        subjects,
        chapters,
        initialSubjectId: "sub_hist",
        initialChapterId: "ch_raj",
        initialTopicId: "top_chauhan",
        initialSubTopicId: "st_rssb",
        onClose: vi.fn(),
        onImportQuestions,
      })
    );

    const pasteModeBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Paste Table Text")
    ) as HTMLButtonElement;
    act(() => {
      pasteModeBtn.click();
    });

    const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
    const csvPayload = [
      "Question,Option A,Option B,Option C,Option D,Answer,Explanation,Sub-Topic",
      '"Q with unknown CSV subtopic","A1","B1","C1","D1","A","Exp 1","NonExistent SubTopic"',
    ].join("\n");

    act(() => {
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      nativeSetter.call(textarea, csvPayload);
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const processBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Process Pasted Data")
    ) as HTMLButtonElement;
    act(() => {
      processBtn.click();
    });

    expect(container.textContent).toContain("Unmatched Sub-Topic: NonExistent SubTopic (will import unassigned)");

    const importBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Import 1 MCQs")
    ) as HTMLButtonElement;
    act(() => {
      importBtn.click();
    });

    expect(onImportQuestions).toHaveBeenCalledTimes(1);
    const imported: Question[] = onImportQuestions.mock.calls[0][0];
    expect(imported).toHaveLength(1);
    expect(imported[0].subtopicId).toBeUndefined();
  });

  it("EditQuestionDialog renders fallback option when question.subtopicId is not in subTopicOptions", () => {
    const chapters = makeSampleChapters();
    const qWithStaleSub: Question = {
      ...chapters[0].topics[0].questions[0],
      subtopicId: "st_legacy_missing",
    };

    const container = renderElement(
      React.createElement(EditQuestionDialog, {
        question: qWithStaleSub,
        chapters,
        onSave: vi.fn(),
        onCancel: vi.fn(),
      })
    );

    const subSelect = container.querySelector('select[aria-label="Edit Question Sub-Topic"]') as HTMLSelectElement;
    expect(subSelect).not.toBeNull();
    expect(subSelect.value).toBe("st_legacy_missing");
    const selectedOption = subSelect.options[subSelect.selectedIndex];
    expect(selectedOption.textContent).toContain("Current Sub-Topic (st_legacy_missing)");
  });

  it("AddQuestionsModal supports inline + New Sub-Topic creation and switching Sub-Topic back to None clears subtopicId on save", async () => {
    const chapters = makeSampleChapters();
    const onImportQuestions = vi.fn();

    const container = renderElement(
      React.createElement(AddQuestionsModal, {
        chapters,
        subjects,
        initialSubjectId: "sub_hist",
        initialChapterId: "ch_raj",
        initialTopicId: "top_chauhan",
        initialSubTopicId: "st_rpsc",
        initialMethod: "manual",
        onClose: vi.fn(),
        onImportQuestions,
      })
    );

    // 1. Test inline + New Sub-Topic creation
    const newSubBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("+ New Sub-Topic")
    ) as HTMLButtonElement;
    expect(newSubBtn).toBeDefined();
    act(() => {
      newSubBtn.click();
    });

    const newSubInput = container.querySelector('input[placeholder="Enter Sub-Topic name..."]') as HTMLInputElement;
    expect(newSubInput).not.toBeNull();
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
      setter.call(newSubInput, "Inline Created SubTopic");
      newSubInput.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const createBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Create"
    ) as HTMLButtonElement;
    await act(async () => {
      createBtn.click();
    });

    expect(saveSubTopicToSupabaseMock).toHaveBeenCalledTimes(1);
    expect(saveSubTopicToSupabaseMock.mock.calls[0][0].title).toBe("Inline Created SubTopic");

    // 2. Fill Manual Question and preview
    const qTextarea = container.querySelector('textarea[placeholder="Enter question..."]') as HTMLTextAreaElement;
    const optA = container.querySelector('input[placeholder="Option A"]') as HTMLInputElement;
    const optB = container.querySelector('input[placeholder="Option B"]') as HTMLInputElement;
    const optC = container.querySelector('input[placeholder="Option C"]') as HTMLInputElement;
    const optD = container.querySelector('input[placeholder="Option D"]') as HTMLInputElement;

    act(() => {
      const taSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      const inSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
      taSetter.call(qTextarea, "Who was Prithviraj Chauhan's father?");
      qTextarea.dispatchEvent(new Event("input", { bubbles: true }));
      inSetter.call(optA, "Someshwar");
      optA.dispatchEvent(new Event("input", { bubbles: true }));
      inSetter.call(optB, "Arnoraj");
      optB.dispatchEvent(new Event("input", { bubbles: true }));
      inSetter.call(optC, "Ajayraj");
      optC.dispatchEvent(new Event("input", { bubbles: true }));
      inSetter.call(optD, "Vigraharaj");
      optD.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const previewBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Preview Question")
    ) as HTMLButtonElement;
    act(() => {
      previewBtn.click();
    });

    // 3. Click "Change Destination", switch Sub-Topic to None (""), re-preview, and Bulk Save
    const changeDestBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Change Destination")
    ) as HTMLButtonElement;
    act(() => {
      changeDestBtn.click();
    });

    const subSelect = Array.from(container.querySelectorAll("select")).find((s) =>
      Array.from(s.options).some((o) => o.textContent?.includes("None (General Topic MCQs)"))
    ) as HTMLSelectElement;
    expect(subSelect).toBeDefined();

    act(() => {
      subSelect.value = "";
      subSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const previewBtn2 = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Preview Question")
    ) as HTMLButtonElement;
    act(() => {
      previewBtn2.click();
    });

    const bulkSaveBtn = container.querySelector("#btn-header-bulk-save") as HTMLButtonElement;
    expect(bulkSaveBtn).not.toBeNull();
    await act(async () => {
      bulkSaveBtn.click();
    });

    expect(commitQuestionsMock).toHaveBeenCalledTimes(1);
    const committed: Question[] = commitQuestionsMock.mock.calls[0][0];
    expect(committed).toHaveLength(1);
    expect(committed[0].subtopicId).toBeUndefined();
  });

  it("HTMLImportMCQModal attaches subtopicId for Question Bank and omits subtopicId for standalone PYQ Paper", async () => {
    const chapters = makeSampleChapters();
    const sampleHtml = `
      <div class="question">
        <p>Q1. Where is Taragarh Fort located?</p>
        <ul><li>A) Ajmer</li><li>B) Jaipur</li><li>C) Udaipur</li><li>D) Kota</li></ul>
        <p>Answer: A</p>
        <p>Explanation: Taragarh Fort is in Ajmer.</p>
      </div>
    `;

    // A. Question Bank destination with selected Sub-Topic
    const container1 = renderElement(
      React.createElement(HTMLImportMCQModal, {
        isOpen: true,
        onClose: vi.fn(),
        subjects,
        chapters,
        initialSubjectId: "sub_hist",
        initialChapterId: "ch_raj",
        initialTopicId: "top_chauhan",
        initialSubTopicId: "st_rpsc",
        onImportQuestions: vi.fn(),
      })
    );

    const pasteTabBtn1 = Array.from(container1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Paste HTML Source")
    ) as HTMLButtonElement;
    act(() => {
      pasteTabBtn1.click();
    });

    const htmlTextarea1 = container1.querySelector("textarea") as HTMLTextAreaElement;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(htmlTextarea1, sampleHtml);
      htmlTextarea1.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const parseBtn1 = Array.from(container1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Parse HTML Questions")
    ) as HTMLButtonElement;
    act(() => {
      parseBtn1.click();
    });

    const openConfirmBtn1 = Array.from(container1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Import 1 Question")
    ) as HTMLButtonElement;
    act(() => {
      openConfirmBtn1.click();
    });

    const confirmBtn1 = Array.from(container1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Yes, Import Now")
    ) as HTMLButtonElement;
    await act(async () => {
      confirmBtn1.click();
    });

    expect(commitQuestionsMock).toHaveBeenCalledTimes(1);
    expect(commitQuestionsMock.mock.calls[0][0][0].subtopicId).toBe("st_rpsc");

    // Unmount first instance cleanly
    act(() => {
      mountedRoot!.unmount();
    });
    mountedRoot = null;
    mountedContainer!.remove();
    mountedContainer = null;
    commitQuestionsMock.mockClear();

    // B. Standalone PYQ Paper destination omits subtopicId even when initialSubTopicId is set
    const container2 = renderElement(
      React.createElement(HTMLImportMCQModal, {
        isOpen: true,
        onClose: vi.fn(),
        subjects,
        chapters,
        initialSubjectId: "sub_hist",
        initialChapterId: "ch_raj",
        initialTopicId: "top_chauhan",
        initialSubTopicId: "st_rpsc",
        initialTargetType: "pyq_paper",
        onImportQuestions: vi.fn(),
      })
    );

    const newPyqRadio = Array.from(container2.querySelectorAll("label")).find((l) =>
      l.textContent?.includes("Create New PYQ Paper")
    )?.querySelector("input") as HTMLInputElement;
    expect(newPyqRadio).toBeDefined();
    act(() => {
      newPyqRadio.click();
    });

    const pasteTabBtn2 = Array.from(container2.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Paste HTML Source")
    ) as HTMLButtonElement;
    act(() => {
      pasteTabBtn2.click();
    });

    const htmlTextarea2 = container2.querySelector("textarea") as HTMLTextAreaElement;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(htmlTextarea2, sampleHtml);
      htmlTextarea2.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const parseBtn2 = Array.from(container2.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Parse HTML Questions")
    ) as HTMLButtonElement;
    act(() => {
      parseBtn2.click();
    });

    const openConfirmBtn2 = Array.from(container2.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Import 1 Question")
    ) as HTMLButtonElement;
    act(() => {
      openConfirmBtn2.click();
    });

    const confirmBtn2 = Array.from(container2.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Yes, Import Now")
    ) as HTMLButtonElement;
    await act(async () => {
      confirmBtn2.click();
    });

    // Standalone PYQ paper does not commit to Question Bank and omits subtopicId
    expect(commitQuestionsMock).not.toHaveBeenCalled();
    expect(savePYQPaperMock).toHaveBeenCalledTimes(1);
    const savedPaper = savePYQPaperMock.mock.calls[0][0];
    expect(savedPaper.questions[0].subtopicId).toBeUndefined();
  });

  it("AIImportModal attaches subtopicId for Subject Bank and omits subtopicId for standalone Live Test Only", async () => {
    const chapters = makeSampleChapters();
    const store: UserQuestionsStore = {
      customSubjects: subjects,
      customChapters: chapters,
      customTopics: [],
      customQuestions: [],
      deletedQuestionIds: [],
    };

    // A. Subject Bank destination attaches selected Sub-Topic
    const container1 = renderElement(
      React.createElement(AIImportModal, {
        isOpen: true,
        onClose: vi.fn(),
        questionsStore: store,
        subjects,
        chapters,
        initialSubjectId: "sub_hist",
        initialChapterId: "ch_raj",
        initialTopicId: "top_chauhan",
        initialSubTopicId: "st_rpsc",
        onImportQuestions: vi.fn(),
      })
    );

    const manualTab1 = Array.from(container1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("4. Manual Add")
    ) as HTMLButtonElement;
    act(() => {
      manualTab1.click();
    });

    const textareas1 = container1.querySelectorAll("textarea");
    const inputs1 = container1.querySelectorAll('input[type="text"]');
    act(() => {
      const taSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      const inSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
      taSetter.call(textareas1[0], "AI Manual Question 1");
      textareas1[0].dispatchEvent(new Event("input", { bubbles: true }));
      // First 4 option text inputs inside manual add card
      const optInputs = Array.from(inputs1).filter((el) =>
        (el as HTMLInputElement).placeholder?.startsWith("Option ")
      ) as HTMLInputElement[];
      optInputs.forEach((inp, i) => {
        inSetter.call(inp, `Opt ${i + 1}`);
        inp.dispatchEvent(new Event("input", { bubbles: true }));
      });
    });

    const previewBtn1 = Array.from(container1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Preview & Add Question")
    ) as HTMLButtonElement;
    act(() => {
      previewBtn1.click();
    });

    const saveBtn1 = Array.from(container1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Save 1 Questions to Database")
    ) as HTMLButtonElement;
    await act(async () => {
      saveBtn1.click();
    });

    expect(commitQuestionsMock).toHaveBeenCalledTimes(1);
    expect(commitQuestionsMock.mock.calls[0][0][0].subtopicId).toBe("st_rpsc");

    // Unmount first instance cleanly
    act(() => {
      mountedRoot!.unmount();
    });
    mountedRoot = null;
    mountedContainer!.remove();
    mountedContainer = null;
    commitQuestionsMock.mockClear();

    // B. Standalone Live Test Only omits subtopicId even when initialSubTopicId is set
    const container2 = renderElement(
      React.createElement(AIImportModal, {
        isOpen: true,
        onClose: vi.fn(),
        questionsStore: store,
        subjects,
        chapters,
        initialSubjectId: "sub_hist",
        initialChapterId: "ch_raj",
        initialTopicId: "top_chauhan",
        initialSubTopicId: "st_rpsc",
        onImportQuestions: vi.fn(),
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    // Switch destination to Live Test Only
    const liveDestBtn = Array.from(container2.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Live Test Only")
    ) as HTMLButtonElement;
    act(() => {
      liveDestBtn.click();
    });

    // Select the mocked Live Test "lt_1"
    const liveSelect = Array.from(container2.querySelectorAll("select")).find((s) =>
      Array.from(s.options).some((o) => o.value === "lt_1")
    ) as HTMLSelectElement;
    expect(liveSelect).toBeDefined();
    act(() => {
      liveSelect.value = "lt_1";
      liveSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const manualTab2 = Array.from(container2.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("4. Manual Add")
    ) as HTMLButtonElement;
    act(() => {
      manualTab2.click();
    });

    const textareas2 = container2.querySelectorAll("textarea");
    const inputs2 = container2.querySelectorAll('input[type="text"]');
    act(() => {
      const taSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      const inSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
      taSetter.call(textareas2[0], "AI Live Test Question");
      textareas2[0].dispatchEvent(new Event("input", { bubbles: true }));
      const optInputs = Array.from(inputs2).filter((el) =>
        (el as HTMLInputElement).placeholder?.startsWith("Option ")
      ) as HTMLInputElement[];
      optInputs.forEach((inp, i) => {
        inSetter.call(inp, `Opt ${i + 1}`);
        inp.dispatchEvent(new Event("input", { bubbles: true }));
      });
    });

    const previewBtn2 = Array.from(container2.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Preview & Add Question")
    ) as HTMLButtonElement;
    act(() => {
      previewBtn2.click();
    });

    const saveBtn2 = Array.from(container2.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Save 1 Questions to Database")
    ) as HTMLButtonElement;
    await act(async () => {
      saveBtn2.click();
    });

    expect(commitQuestionsMock).not.toHaveBeenCalled();
    expect(saveLiveTestMock).toHaveBeenCalledTimes(1);
    const savedLiveTest = saveLiveTestMock.mock.calls[0][0];
    expect(savedLiveTest.questions[0].subtopicId).toBeUndefined();
  });
});
