// @vitest-environment jsdom
// tests/admin-syllabus-serial-order.test.tsx
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AdminSyllabusSection } from "../src/components/admin/AdminSyllabusSection";
import { triggerAdminToast } from "../src/utils/adminToast";
import type { Chapter, Subject, UserQuestionsStore } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../src/utils/adminToast", () => ({
  triggerAdminToast: vi.fn(),
  triggerDatabaseSavedToast: vi.fn(),
  showAppToast: vi.fn(),
  showAdminToast: vi.fn(),
}));

const saveSubjectToSupabaseMock = vi.fn().mockResolvedValue({
  success: true,
  cloudSynced: false,
  message: "Saved locally",
});
const saveChapterToSupabaseMock = vi.fn().mockResolvedValue({
  success: true,
  cloudSynced: false,
  message: "Saved locally",
});
const saveTopicToSupabaseMock = vi.fn().mockResolvedValue({
  success: true,
  cloudSynced: false,
  message: "Saved locally",
});
const saveSubTopicToSupabaseMock = vi.fn().mockResolvedValue({
  success: true,
  cloudSynced: false,
  message: "Saved locally",
});

vi.mock("../src/utils/supabaseSyncService", () => ({
  saveSubjectToSupabase: (...args: any[]) => saveSubjectToSupabaseMock(...args),
  saveChapterToSupabase: (...args: any[]) => saveChapterToSupabaseMock(...args),
  saveTopicToSupabase: (...args: any[]) => saveTopicToSupabaseMock(...args),
  saveSubTopicToSupabase: (...args: any[]) => saveSubTopicToSupabaseMock(...args),
}));

const subjects: Subject[] = [
  { id: "sub_a", name: "Alpha Subject", hindiName: "अल्फा", order: 1 },
  { id: "sub_b", name: "Beta Subject", hindiName: "बीटा", order: 2 },
  { id: "sub_c", name: "Gamma Subject", hindiName: "गामा", order: 3 },
];

const chapterNames: Chapter[] = [
  { id: "ch_1", subjectId: "sub_a", number: 1, title: "Chapter One", hindiTitle: "अध्याय एक", topics: [] },
  { id: "ch_2", subjectId: "sub_a", number: 2, title: "Chapter Two", hindiTitle: "अध्याय दो", topics: [] },
  { id: "ch_3", subjectId: "sub_a", number: 3, title: "Chapter Three", hindiTitle: "अध्याय तीन", topics: [] },
];

const makeTopicChapters = (): Chapter[] => [
  {
    id: "ch_topics",
    subjectId: "sub_a",
    number: 1,
    title: "Topic Chapter",
    hindiTitle: "विषय अध्याय",
    topics: [
      {
        id: "top_1",
        chapterId: "ch_topics",
        subjectId: "sub_a",
        number: 1,
        title: "Topic One",
        hindiTitle: "विषय एक",
        subTopics: [],
        questions: [],
      },
      {
        id: "top_2",
        chapterId: "ch_topics",
        subjectId: "sub_a",
        number: 2,
        title: "Topic Two",
        hindiTitle: "विषय दो",
        subTopics: [],
        questions: [],
      },
      {
        id: "top_3",
        chapterId: "ch_topics",
        subjectId: "sub_a",
        number: 3,
        title: "Topic Three",
        hindiTitle: "विषय तीन",
        subTopics: [],
        questions: [],
      },
    ],
  },
];

const makeSubTopicChapters = (): Chapter[] => [
  {
    id: "ch_sub",
    subjectId: "sub_a",
    number: 1,
    title: "Sub Chapter",
    hindiTitle: "उप अध्याय",
    topics: [
      {
        id: "top_sub",
        chapterId: "ch_sub",
        subjectId: "sub_a",
        number: 1,
        title: "Sub Topic Parent",
        hindiTitle: "उप विषय",
        questions: [],
        subTopics: [
          {
            id: "st_1",
            topicId: "top_sub",
            chapterId: "ch_sub",
            subjectId: "sub_a",
            number: 1,
            title: "Sub One",
            hindiTitle: "उप एक",
            questions: [],
          },
          {
            id: "st_2",
            topicId: "top_sub",
            chapterId: "ch_sub",
            subjectId: "sub_a",
            number: 2,
            title: "Sub Two",
            hindiTitle: "उप दो",
            questions: [],
          },
          {
            id: "st_3",
            topicId: "top_sub",
            chapterId: "ch_sub",
            subjectId: "sub_a",
            number: 3,
            title: "Sub Three",
            hindiTitle: "उप तीन",
            questions: [],
          },
        ],
      },
    ],
  },
];

function setInputValue(input: HTMLInputElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  descriptor?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function findButtonByText(container: HTMLElement, matcher: RegExp | string): HTMLButtonElement | null {
  const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button"));
  return (
    buttons.find((btn) => {
      const txt = (btn.textContent || "").trim();
      return typeof matcher === "string" ? txt === matcher : matcher.test(txt);
    }) || null
  );
}

function renderSection(
  root: ReactDOM.Root,
  overrides: Partial<React.ComponentProps<typeof AdminSyllabusSection>> = {}
) {
  return root.render(
    <AdminSyllabusSection
      subjects={overrides.subjects ?? subjects}
      chapters={overrides.chapters ?? []}
      questionsStore={overrides.questionsStore}
      onStoreUpdated={overrides.onStoreUpdated}
      onShowAddSubject={vi.fn()}
      onShowAddChapter={vi.fn()}
      onShowAddTopic={vi.fn()}
      onShowAddSubTopic={vi.fn()}
      onShowAddQuestions={vi.fn()}
      onShowManageSyllabus={vi.fn()}
      onShowManageExamCategories={vi.fn()}
      promptDeleteSubject={vi.fn()}
      promptDeleteChapter={vi.fn()}
      promptDeleteTopic={vi.fn()}
      promptDeleteSubTopic={vi.fn()}
      isDeletingCloud={false}
      syllabusViewTab="tree"
      setSyllabusViewTab={vi.fn()}
      {...overrides}
    />
  );
}

async function changeSerial(container: HTMLElement, label: string, nextSerial: string) {
  const chip = container.querySelector<HTMLButtonElement>(`button[title="Change ${label} serial number"]`);
  expect(chip).toBeTruthy();

  await act(async () => {
    chip!.click();
  });

  const input = container.querySelector<HTMLInputElement>(`input[aria-label="${label} serial number"]`);
  expect(input).toBeTruthy();

  await act(async () => {
    input!.focus();
    setInputValue(input!, nextSerial);
    input!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
}

describe("AdminSyllabusSection serial order editing", () => {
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

  it("moves a subject to the typed serial and renumbers all subjects", async () => {
    const onStoreUpdated = vi.fn();
    const store: UserQuestionsStore = {
      customSubjects: subjects.map((s) => ({ ...s })),
      customChapters: [],
      customTopics: [],
      customQuestions: [],
    };

    await act(async () => {
      await renderSection(root, { subjects, chapters: [], questionsStore: store, onStoreUpdated });
    });

    await changeSerial(container, "Subject", "3");

    expect(onStoreUpdated).toHaveBeenCalled();
    const updatedStore: UserQuestionsStore = onStoreUpdated.mock.calls[onStoreUpdated.mock.calls.length - 1][0];
    const orderById = Object.fromEntries((updatedStore.customSubjects || []).map((s) => [s.id, s.order]));
    expect(orderById).toEqual({ sub_a: 3, sub_b: 1, sub_c: 2 });
    expect(triggerAdminToast).toHaveBeenCalledWith(
      "update",
      "Serial Updated",
      expect.stringContaining("moved to #3")
    );
  });

  it("moves a chapter to the typed serial inside its subject", async () => {
    const onStoreUpdated = vi.fn();
    const store: UserQuestionsStore = {
      customSubjects: [{ ...subjects[0] }],
      customChapters: chapterNames.map((c) => ({ ...c })),
      customTopics: [],
      customQuestions: [],
    };

    await act(async () => {
      await renderSection(root, {
        subjects: [subjects[0]],
        chapters: chapterNames,
        questionsStore: store,
        onStoreUpdated,
      });
    });

    const subjectTitle = Array.from(container.querySelectorAll("h3")).find((h) =>
      h.textContent?.includes("Alpha Subject")
    );
    expect(subjectTitle).toBeTruthy();
    await act(async () => {
      subjectTitle!.click();
    });

    await changeSerial(container, "Chapter", "3");

    expect(onStoreUpdated).toHaveBeenCalled();
    const updatedStore: UserQuestionsStore = onStoreUpdated.mock.calls[onStoreUpdated.mock.calls.length - 1][0];
    const numberById = Object.fromEntries((updatedStore.customChapters || []).map((c) => [c.id, c.number]));
    expect(numberById).toEqual({ ch_1: 3, ch_2: 1, ch_3: 2 });
  });

  it("reorders the chapter topics array as well as topic numbers", async () => {
    const onStoreUpdated = vi.fn();
    const chapters = makeTopicChapters();
    const store: UserQuestionsStore = {
      customSubjects: [{ ...subjects[0] }],
      customChapters: chapters.map((c) => ({ ...c, topics: (c.topics || []).map((t) => ({ ...t })) })),
      customTopics: [],
      customQuestions: [],
    };

    await act(async () => {
      await renderSection(root, {
        subjects: [subjects[0]],
        chapters,
        questionsStore: store,
        onStoreUpdated,
      });
    });

    const subjectTitle = Array.from(container.querySelectorAll("h3")).find((h) =>
      h.textContent?.includes("Alpha Subject")
    );
    await act(async () => {
      subjectTitle!.click();
    });

    const chapterTitle = Array.from(container.querySelectorAll("p")).find((p) =>
      p.textContent?.includes("Topic Chapter")
    );
    expect(chapterTitle).toBeTruthy();
    await act(async () => {
      chapterTitle!.click();
    });

    await changeSerial(container, "Topic", "3");

    expect(onStoreUpdated).toHaveBeenCalled();
    const updatedStore: UserQuestionsStore = onStoreUpdated.mock.calls[onStoreUpdated.mock.calls.length - 1][0];
    const updatedTopics = updatedStore.customChapters?.[0]?.topics || [];
    expect(updatedTopics.map((t) => t.id)).toEqual(["top_2", "top_3", "top_1"]);
    expect(updatedTopics.map((t) => t.number)).toEqual([1, 2, 3]);
  });

  it("reorders sub-topics and renumbers them 1..N", async () => {
    const onStoreUpdated = vi.fn();
    const chapters = makeSubTopicChapters();
    const store: UserQuestionsStore = {
      customSubjects: [{ ...subjects[0] }],
      customChapters: chapters.map((c) => ({
        ...c,
        topics: (c.topics || []).map((t) => ({
          ...t,
          subTopics: (t.subTopics || []).map((st) => ({ ...st })),
        })),
      })),
      customSubTopics: chapters[0].topics[0].subTopics?.map((st) => ({ ...st })) || [],
      customTopics: [],
      customQuestions: [],
    };

    await act(async () => {
      await renderSection(root, {
        subjects: [subjects[0]],
        chapters,
        questionsStore: store,
        onStoreUpdated,
      });
    });

    const subjectTitle = Array.from(container.querySelectorAll("h3")).find((h) =>
      h.textContent?.includes("Alpha Subject")
    );
    await act(async () => {
      subjectTitle!.click();
    });

    const chapterTitle = Array.from(container.querySelectorAll("p")).find((p) =>
      p.textContent?.includes("Sub Chapter")
    );
    await act(async () => {
      chapterTitle!.click();
    });

    const topicTitle = Array.from(container.querySelectorAll("p")).find((p) =>
      p.textContent?.includes("Sub Topic Parent")
    );
    expect(topicTitle).toBeTruthy();
    await act(async () => {
      topicTitle!.click();
    });

    await changeSerial(container, "Sub-Topic", "3");

    expect(onStoreUpdated).toHaveBeenCalled();
    const updatedStore: UserQuestionsStore = onStoreUpdated.mock.calls[onStoreUpdated.mock.calls.length - 1][0];
    const updatedSubTopics = updatedStore.customChapters?.[0]?.topics?.[0]?.subTopics || [];
    expect(updatedSubTopics.map((st) => st.id)).toEqual(["st_2", "st_3", "st_1"]);
    expect(updatedSubTopics.map((st) => st.number)).toEqual([1, 2, 3]);
    expect(saveSubTopicToSupabaseMock).toHaveBeenCalled();
  });

  it("supports order mode arrows and shows the serial-edit guard while searching", async () => {
    const onStoreUpdated = vi.fn();
    const store: UserQuestionsStore = {
      customSubjects: subjects.map((s) => ({ ...s })),
      customChapters: [],
      customTopics: [],
      customQuestions: [],
    };

    await act(async () => {
      await renderSection(root, { subjects, chapters: [], questionsStore: store, onStoreUpdated });
    });

    const orderBtn = findButtonByText(container, /^Order$/);
    expect(orderBtn).toBeTruthy();
    await act(async () => {
      orderBtn!.click();
    });
    expect(container.textContent).toContain("Order mode is on");

    const moveDownButtons = Array.from(container.querySelectorAll<HTMLButtonElement>('button[title="Move down"]'));
    expect(moveDownButtons.length).toBeGreaterThan(0);
    await act(async () => {
      moveDownButtons[0].click();
    });
    expect(onStoreUpdated).toHaveBeenCalled();

    vi.clearAllMocks();
    const searchInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Search subjects, chapters, topics, sub-topics..."]'
    );
    expect(searchInput).toBeTruthy();
    await act(async () => {
      searchInput!.focus();
      setInputValue(searchInput!, "Alpha");
      await Promise.resolve();
    });

    const chip = container.querySelector<HTMLButtonElement>('button[title="Change Subject serial number"]');
    expect(chip).toBeTruthy();
    await act(async () => {
      chip!.click();
    });

    expect(container.querySelector('input[aria-label="Subject serial number"]')).toBeNull();
    expect(triggerAdminToast).toHaveBeenCalledWith(
      "info",
      "Search Active",
      "Clear search to change serial numbers."
    );
  });
});
