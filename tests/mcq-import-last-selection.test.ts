// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { HTMLImportMCQModal } from "../src/components/admin/HTMLImportMCQModal";
import { AIImportModal } from "../src/components/AIImportModal";
import {
  LAST_MCQ_IMPORT_SELECTION_KEY,
  loadLastMcqImportSelection,
  saveLastMcqImportSelection,
} from "../src/lib/mcqImport/lastSelection";
import { saveUserQuestionsStore } from "../src/utils/questionsStorage";
import type { Chapter, Subject, UserQuestionsStore } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const commitQuestionsMock = vi.fn().mockResolvedValue({
  success: true,
  committedCount: 1,
  skippedCount: 0,
  failedCount: 0,
  batchId: "batch_test_last_sel",
  cloudSynced: false,
  message: "Saved locally",
  failedQuestionIds: [],
  skippedQuestionIds: [],
  batchErrors: [],
});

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
  };
});

vi.mock("../src/utils/liveTestStorage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/utils/liveTestStorage")>();
  return {
    ...actual,
    loadLocalLiveTests: vi.fn().mockReturnValue([]),
    fetchLiveTests: vi.fn().mockResolvedValue([]),
  };
});

vi.mock("../src/utils/supabaseSyncService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/utils/supabaseSyncService")>();
  return {
    ...actual,
    fetchQuestionsByTopic: vi.fn().mockResolvedValue([]),
    fetchSubTopicsFromSupabase: vi.fn().mockResolvedValue([]),
    fetchSubjects: vi.fn().mockResolvedValue([]),
    fetchChapters: vi.fn().mockResolvedValue([]),
    fetchTopics: vi.fn().mockResolvedValue([]),
  };
});

const subjects: Subject[] = [
  { id: "sub_eco", name: "Economics", hindiName: "अर्थशास्त्र" },
  { id: "sub_hist", name: "Rajasthan History", hindiName: "राजस्थान इतिहास" },
];

const chapters: Chapter[] = [
  {
    id: "ch_eco_1",
    subjectId: "sub_eco",
    number: 1,
    title: "Fiscal Policy",
    hindiTitle: "राजकोषीय नीति",
    description: "",
    topics: [
      {
        id: "top_budget",
        chapterId: "ch_eco_1",
        subjectId: "sub_eco",
        title: "Budget",
        hindiTitle: "बजट",
        questions: [],
        subTopics: [
          { id: "st_deficits", topicId: "top_budget", chapterId: "ch_eco_1", subjectId: "sub_eco", title: "Deficits", hindiTitle: "घाटे", number: 1, questions: [] },
        ],
      },
    ],
  },
  {
    id: "ch_hist_1",
    subjectId: "sub_hist",
    number: 1,
    title: "Ancient History",
    hindiTitle: "प्राचीन इतिहास",
    description: "",
    topics: [
      {
        id: "top_kalibanga",
        chapterId: "ch_hist_1",
        subjectId: "sub_hist",
        title: "Kalibanga",
        hindiTitle: "कालीबंगा",
        questions: [],
      },
    ],
  },
  {
    id: "ch_hist_2",
    subjectId: "sub_hist",
    number: 2,
    title: "Mewar Dynasty",
    hindiTitle: "मेवाड़ राजवंश",
    description: "",
    topics: [
      {
        id: "top_pratap",
        chapterId: "ch_hist_2",
        subjectId: "sub_hist",
        title: "Maharana Pratap",
        hindiTitle: "महाराणा प्रताप",
        questions: [],
      },
      {
        id: "top_kumbha",
        chapterId: "ch_hist_2",
        subjectId: "sub_hist",
        title: "Maharana Kumbha",
        hindiTitle: "महाराणा कुम्भा",
        questions: [],
        subTopics: [
          { id: "st_arch", topicId: "top_kumbha", chapterId: "ch_hist_2", subjectId: "sub_hist", title: "Architecture", hindiTitle: "स्थापत्य", number: 1, questions: [] },
          { id: "st_lit", topicId: "top_kumbha", chapterId: "ch_hist_2", subjectId: "sub_hist", title: "Literature", hindiTitle: "साहित्य", number: 2, questions: [] },
        ],
      },
    ],
  },
];

const emptyStore: UserQuestionsStore = {
  customSubjects: subjects,
  customChapters: chapters,
  customTopics: [],
  customSubTopics: [],
  customQuestions: [],
  deletedQuestionIds: [],
};

let mountedRoot: ReactDOM.Root | null = null;
let mountedContainer: HTMLDivElement | null = null;

function renderElement(el: React.ReactElement): HTMLDivElement {
  mountedContainer = document.createElement("div");
  document.body.appendChild(mountedContainer);
  mountedRoot = ReactDOM.createRoot(mountedContainer);
  act(() => {
    mountedRoot!.render(el);
  });
  return mountedContainer;
}

function unmountElement() {
  if (mountedRoot) {
    act(() => {
      mountedRoot!.unmount();
    });
    mountedRoot = null;
  }
  if (mountedContainer) {
    mountedContainer.remove();
    mountedContainer = null;
  }
}

function openFieldSyllabusSheet(container: HTMLElement, fieldLabel: "Subject" | "Chapter" | "Topic") {
  const label = Array.from(container.querySelectorAll("label")).find(
    (l) => l.textContent?.trim() === fieldLabel
  );
  expect(label).toBeTruthy();
  const fieldContainer = label!.closest("div.space-y-1\\.5") || label!.parentElement?.parentElement;
  expect(fieldContainer).toBeTruthy();
  const triggerBtn = Array.from(fieldContainer!.querySelectorAll("button")).find(
    (b) => !b.textContent?.includes("Add New Topic") && !b.textContent?.includes("Close")
  ) as HTMLButtonElement;
  expect(triggerBtn).toBeTruthy();
  act(() => {
    triggerBtn.click();
  });
}

function selectFromSyllabusSheet(
  container: HTMLElement,
  fieldLabel: "Subject" | "Chapter" | "Topic",
  optionText: string
) {
  openFieldSyllabusSheet(container, fieldLabel);

  const optionBtn = Array.from(document.body.querySelectorAll("button")).find((b) =>
    b.textContent?.includes(optionText)
  ) as HTMLButtonElement;
  expect(optionBtn).toBeTruthy();
  act(() => {
    optionBtn.click();
  });
}

describe("Auto-Remember Last MCQ Import Selection", () => {
  beforeEach(() => {
    window.localStorage.clear();
    saveUserQuestionsStore(emptyStore);
    commitQuestionsMock.mockClear();
  });

  afterEach(() => {
    unmountElement();
  });

  it("persists and loads selection via lastSelection storage helpers", () => {
    expect(loadLastMcqImportSelection()).toBeNull();

    saveLastMcqImportSelection({
      subjectId: "sub_hist",
      chapterId: "ch_hist_2",
      topicId: "top_kumbha",
      subTopicId: "st_lit",
    });

    expect(loadLastMcqImportSelection()).toEqual({
      subjectId: "sub_hist",
      chapterId: "ch_hist_2",
      topicId: "top_kumbha",
      subTopicId: "st_lit",
    });

    window.localStorage.setItem(LAST_MCQ_IMPORT_SELECTION_KEY, "{invalid_json");
    expect(loadLastMcqImportSelection()).toBeNull();
  });

  it("AIImportModal saves last selection on commit and restores it on reopen without initial props", async () => {
    // 1. Open AIImportModal and select non-default Subject -> Chapter -> Topic -> Sub-Topic
    const c1 = renderElement(
      React.createElement(AIImportModal, {
        isOpen: true,
        onClose: vi.fn(),
        questionsStore: emptyStore,
        subjects,
        chapters,
        onImportQuestions: vi.fn(),
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    selectFromSyllabusSheet(c1, "Subject", "Rajasthan History");
    selectFromSyllabusSheet(c1, "Chapter", "Mewar Dynasty");
    selectFromSyllabusSheet(c1, "Topic", "Maharana Kumbha");

    const subTopicSelect1 = Array.from(c1.querySelectorAll("select")).find((s) =>
      Array.from(s.options).some((o) => o.value === "st_lit")
    ) as HTMLSelectElement;
    expect(subTopicSelect1).toBeTruthy();
    act(() => {
      subTopicSelect1.value = "st_lit";
      subTopicSelect1.dispatchEvent(new Event("change", { bubbles: true }));
    });

    // Add 1 manual question and commit
    const manualTab = Array.from(c1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("4. Manual Add")
    ) as HTMLButtonElement;
    act(() => {
      manualTab.click();
    });

    const ta = c1.querySelector("textarea") as HTMLTextAreaElement;
    const optInputs = Array.from(c1.querySelectorAll('input[type="text"]')).filter((el) =>
      (el as HTMLInputElement).placeholder?.startsWith("Option ")
    ) as HTMLInputElement[];
    act(() => {
      const taSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      const inSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
      taSetter.call(ta, "Who wrote Sangeet Raj?");
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      optInputs.forEach((inp, idx) => {
        inSetter.call(inp, `Opt ${idx + 1}`);
        inp.dispatchEvent(new Event("input", { bubbles: true }));
      });
    });

    const previewBtn = Array.from(c1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Preview & Add Question")
    ) as HTMLButtonElement;
    act(() => {
      previewBtn.click();
    });

    const saveBtn = Array.from(c1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Save 1 Questions to Database")
    ) as HTMLButtonElement;
    await act(async () => {
      saveBtn.click();
    });

    expect(commitQuestionsMock).toHaveBeenCalledTimes(1);
    expect(commitQuestionsMock.mock.calls[0][0][0].subtopicId).toBe("st_lit");
    expect(loadLastMcqImportSelection()).toEqual({
      subjectId: "sub_hist",
      chapterId: "ch_hist_2",
      topicId: "top_kumbha",
      subTopicId: "st_lit",
    });

    // 2. Unmount (simulate Done & Close) and reopen fresh AIImportModal with NO initial* props
    unmountElement();

    const c2 = renderElement(
      React.createElement(AIImportModal, {
        isOpen: true,
        onClose: vi.fn(),
        questionsStore: emptyStore,
        subjects,
        chapters,
        onImportQuestions: vi.fn(),
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(c2.textContent).toContain("Rajasthan History");
    expect(c2.textContent).toContain("Mewar Dynasty");
    expect(c2.textContent).toContain("Maharana Kumbha");
    const selects2 = Array.from(c2.querySelectorAll("select")) as HTMLSelectElement[];
    expect(selects2.some((s) => s.value === "st_lit")).toBe(true);

    // 3. Explicit initial* props still override remembered selection
    unmountElement();
    const c3 = renderElement(
      React.createElement(AIImportModal, {
        isOpen: true,
        onClose: vi.fn(),
        questionsStore: emptyStore,
        subjects,
        chapters,
        initialSubjectId: "sub_eco",
        initialChapterId: "ch_eco_1",
        initialTopicId: "top_budget",
        initialSubTopicId: "st_deficits",
        onImportQuestions: vi.fn(),
      })
    );

    expect(c3.textContent).toContain("Economics");
    expect(c3.textContent).toContain("Fiscal Policy");
    expect(c3.textContent).toContain("Budget");
    const selects3 = Array.from(c3.querySelectorAll("select")) as HTMLSelectElement[];
    expect(selects3.some((s) => s.value === "st_deficits")).toBe(true);
  });

  it("HTMLImportMCQModal restores remembered selection without initial props and saves on Question Bank commit", async () => {
    saveLastMcqImportSelection({
      subjectId: "sub_hist",
      chapterId: "ch_hist_2",
      topicId: "top_kumbha",
      subTopicId: "st_arch",
    });

    const c1 = renderElement(
      React.createElement(HTMLImportMCQModal, {
        isOpen: true,
        onClose: vi.fn(),
        subjects,
        chapters,
        questionsStore: emptyStore,
        onImportQuestions: vi.fn(),
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(c1.textContent).toContain("Rajasthan History");
    expect(c1.textContent).toContain("मेवाड़ राजवंश");
    expect(c1.textContent).toContain("महाराणा कुम्भा");
    const selects1 = Array.from(c1.querySelectorAll("select")) as HTMLSelectElement[];
    expect(selects1.some((s) => s.value === "st_arch")).toBe(true);

    // Change sub-topic to st_lit and import HTML
    const subTopicSelect = selects1.find((s) => Array.from(s.options).some((o) => o.value === "st_lit"))!;
    act(() => {
      subTopicSelect.value = "st_lit";
      subTopicSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const pasteTabBtn = Array.from(c1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Paste HTML Source")
    ) as HTMLButtonElement;
    act(() => {
      pasteTabBtn.click();
    });

    const htmlTextarea = c1.querySelector("textarea") as HTMLTextAreaElement;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(
        htmlTextarea,
        `<div class="question"><p>Q1. Test Kumbha question?</p><ul><li>A) One</li><li>B) Two</li><li>C) Three</li><li>D) Four</li></ul><p>Answer: A</p></div>`
      );
      htmlTextarea.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const parseBtn = Array.from(c1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Parse HTML Questions")
    ) as HTMLButtonElement;
    act(() => {
      parseBtn.click();
    });

    const openConfirmBtn = Array.from(c1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Import 1 Question")
    ) as HTMLButtonElement;
    act(() => {
      openConfirmBtn.click();
    });

    const confirmBtn = Array.from(c1.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Yes, Import Now")
    ) as HTMLButtonElement;
    await act(async () => {
      confirmBtn.click();
    });

    expect(commitQuestionsMock).toHaveBeenCalledTimes(1);
    expect(commitQuestionsMock.mock.calls[0][0][0].subtopicId).toBe("st_lit");
    expect(loadLastMcqImportSelection()).toEqual({
      subjectId: "sub_hist",
      chapterId: "ch_hist_2",
      topicId: "top_kumbha",
      subTopicId: "st_lit",
    });

    // Reopen fresh HTMLImportMCQModal without initial props -> remembers st_lit
    unmountElement();
    const c2 = renderElement(
      React.createElement(HTMLImportMCQModal, {
        isOpen: true,
        onClose: vi.fn(),
        subjects,
        chapters,
        questionsStore: emptyStore,
        onImportQuestions: vi.fn(),
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    const selects2 = Array.from(c2.querySelectorAll("select")) as HTMLSelectElement[];
    expect(selects2.some((s) => s.value === "st_lit")).toBe(true);
  });

  it("AIImportModal falls back cleanly when remembered IDs no longer exist", async () => {
    saveLastMcqImportSelection({
      subjectId: "sub_deleted",
      chapterId: "ch_deleted",
      topicId: "top_deleted",
      subTopicId: "st_deleted",
    });

    const c = renderElement(
      React.createElement(AIImportModal, {
        isOpen: true,
        onClose: vi.fn(),
        questionsStore: emptyStore,
        subjects,
        chapters,
        onImportQuestions: vi.fn(),
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(c.textContent).not.toContain("Select Subject");
    expect(c.textContent).not.toContain("Select Chapter");
    expect(c.textContent).not.toContain("sub_deleted");
    expect(c.textContent).not.toContain("ch_deleted");
    expect(c.textContent).not.toContain("top_deleted");
    expect(c.textContent).not.toContain("st_deleted");
    expect(c.textContent).toContain("Target Syllabus");
  });
});
