// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  ExcelCsvQuestionImporter,
  resolveSubTopicFromRow,
} from "../src/components/admin/ExcelCsvQuestionImporter";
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

vi.mock("../src/utils/adminToast", () => ({
  triggerAdminToast: vi.fn(),
  triggerDatabaseSavedToast: vi.fn(),
  showAppToast: vi.fn(),
  showAdminToast: vi.fn(),
}));

vi.mock("../src/utils/supabaseSyncService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/utils/supabaseSyncService")>();
  return {
    ...actual,
    saveSubTopicToSupabase: vi.fn().mockResolvedValue({ success: true, cloudSynced: false, message: "Saved locally" }),
    fetchQuestionsByTopic: vi.fn().mockResolvedValue([]),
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
});
