// @vitest-environment jsdom
// tests/subtopics-admin-syllabus.test.tsx
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AddSubTopicModal } from "../src/components/AddSubTopicModal";
import { AdminSyllabusSection } from "../src/components/admin/AdminSyllabusSection";
import { AdminTab } from "../src/components/AdminTab";
import type { Chapter, Subject, UserQuestionsStore } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../src/utils/adminToast", () => ({
  triggerAdminToast: vi.fn(),
  triggerDatabaseSavedToast: vi.fn(),
  showAppToast: vi.fn(),
  showAdminToast: vi.fn(),
}));

const deleteSubTopicFromSupabaseMock = vi.fn().mockResolvedValue({
  success: true,
  cloudSynced: false,
  message: "Deleted locally",
});
const saveSubTopicToSupabaseMock = vi.fn().mockResolvedValue({
  success: true,
  cloudSynced: false,
  message: "Saved locally",
});

vi.mock("../src/utils/supabaseSyncService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/utils/supabaseSyncService")>();
  return {
    ...actual,
    deleteSubTopicFromSupabase: (...args: any[]) => deleteSubTopicFromSupabaseMock(...args),
    saveSubTopicToSupabase: (...args: any[]) => saveSubTopicToSupabaseMock(...args),
    getPendingCloudSyncCount: vi.fn().mockResolvedValue(0),
  };
});

const subjects: Subject[] = [
  { id: "sub_hist", name: "Rajasthan History", hindiName: "राजस्थान इतिहास" },
  { id: "sub_geo", name: "Rajasthan Geography", hindiName: "राजस्थान भूगोल" },
];

const makeChapters = (): Chapter[] => [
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
            id: "st_existing",
            topicId: "top_chauhan",
            chapterId: "ch_raj",
            subjectId: "sub_hist",
            number: 1,
            title: "Ajmer Chauhans",
            hindiTitle: "अजमेर के चौहान",
            questions: [
              {
                id: "q_1",
                text: "Who founded Ajmer?",
                options: ["Ajayraj", "Arnoraj", "Vigraharaj", "Prithviraj"],
                correctIndex: 0,
                explanation: "Ajayraj founded Ajmer in 1113 AD.",
                topicId: "top_chauhan",
                subtopicId: "st_existing",
              },
            ],
          },
          {
            id: "st_second",
            topicId: "top_chauhan",
            chapterId: "ch_raj",
            subjectId: "sub_hist",
            number: 2,
            title: "Ranthambore Chauhans",
            hindiTitle: "रणथंभौर के चौहान",
            questions: [],
          },
        ],
        questions: [
          {
            id: "q_1",
            text: "Who founded Ajmer?",
            options: ["Ajayraj", "Arnoraj", "Vigraharaj", "Prithviraj"],
            correctIndex: 0,
            explanation: "Ajayraj founded Ajmer in 1113 AD.",
            topicId: "top_chauhan",
            subtopicId: "st_existing",
          },
        ],
      },
    ],
  },
  {
    id: "ch_geo",
    subjectId: "sub_geo",
    number: 1,
    title: "Physical Divisions",
    hindiTitle: "भौतिक प्रदेश",
    topics: [
      {
        id: "top_desert",
        chapterId: "ch_geo",
        subjectId: "sub_geo",
        number: 1,
        title: "Thar Desert",
        hindiTitle: "थार मरुस्थल",
        subTopics: [],
        questions: [],
      },
    ],
  },
];

function setInputValue(input: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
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

describe("Admin AddSubTopicModal", () => {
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

  it("creates a SubTopic with English and Hindi titles under the selected Topic", async () => {
    const onAddSubTopic = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    await act(async () => {
      root.render(
        <AddSubTopicModal
          subjects={subjects}
          chapters={makeChapters()}
          initialSubjectId="sub_hist"
          initialChapterId="ch_raj"
          initialTopicId="top_chauhan"
          onAddSubTopic={onAddSubTopic}
          onClose={onClose}
        />
      );
    });

    const titleInput = container.querySelector<HTMLInputElement>('input[placeholder*="e.g. RPSC PYQ" i]');
    expect(titleInput).toBeTruthy();

    const hindiInput = container.querySelector<HTMLInputElement>("#input-subtopic-title-hi");
    expect(hindiInput).toBeTruthy();

    const orderInput = container.querySelector<HTMLInputElement>("#input-subtopic-order");
    expect(orderInput).toBeTruthy();

    await act(async () => {
      setInputValue(titleInput!, "RPSC PYQ");
      setInputValue(hindiInput!, "आरपीएससी पीवाईक्यू");
      setInputValue(orderInput!, "5");
    });

    const submitBtn = findButtonByText(container, /Create Sub-Topic/i);
    expect(submitBtn).toBeTruthy();

    await act(async () => {
      submitBtn!.click();
    });

    expect(onAddSubTopic).toHaveBeenCalledWith(
      "top_chauhan",
      expect.objectContaining({
        topicId: "top_chauhan",
        chapterId: "ch_raj",
        subjectId: "sub_hist",
        title: "RPSC PYQ",
        hindiTitle: "आरपीएससी पीवाईक्यू",
        number: 5,
      })
    );
  });

  it("cascades Subject -> Chapter -> Topic pickers when switching Subject", async () => {
    const onAddSubTopic = vi.fn().mockResolvedValue(undefined);

    await act(async () => {
      root.render(
        <AddSubTopicModal
          subjects={subjects}
          chapters={makeChapters()}
          initialSubjectId="sub_hist"
          initialChapterId="ch_raj"
          initialTopicId="top_chauhan"
          onAddSubTopic={onAddSubTopic}
          onClose={vi.fn()}
        />
      );
    });

    const subjectSelect = container.querySelector<HTMLSelectElement>("#select-subtopic-subject");
    expect(subjectSelect).toBeTruthy();

    await act(async () => {
      setInputValue(subjectSelect!, "sub_geo");
    });

    const chapterSelect = container.querySelector<HTMLSelectElement>("#select-subtopic-chapter");
    const topicSelect = container.querySelector<HTMLSelectElement>("#select-subtopic-topic");
    expect(chapterSelect?.value).toBe("ch_geo");
    expect(topicSelect?.value).toBe("top_desert");

    const titleInput = container.querySelector<HTMLInputElement>('input[placeholder*="e.g. RPSC PYQ" i]');
    await act(async () => {
      setInputValue(titleInput!, "Dunes & Plains");
    });

    const submitBtn = findButtonByText(container, /Create Sub-Topic/i);
    await act(async () => {
      submitBtn!.click();
    });

    expect(onAddSubTopic).toHaveBeenCalledWith(
      "top_desert",
      expect.objectContaining({
        topicId: "top_desert",
        chapterId: "ch_geo",
        subjectId: "sub_geo",
        title: "Dunes & Plains",
      })
    );
  });

  it("shows duplicate Sub-Topic validation error and blocks submission when title already exists in topic", async () => {
    const onAddSubTopic = vi.fn().mockResolvedValue(undefined);

    await act(async () => {
      root.render(
        <AddSubTopicModal
          subjects={subjects}
          chapters={makeChapters()}
          initialSubjectId="sub_hist"
          initialChapterId="ch_raj"
          initialTopicId="top_chauhan"
          onAddSubTopic={onAddSubTopic}
          onClose={vi.fn()}
        />
      );
    });

    const titleInput = container.querySelector<HTMLInputElement>('input[placeholder*="e.g. RPSC PYQ" i]');
    await act(async () => {
      setInputValue(titleInput!, "ajmer chauhans");
    });

    const submitBtn = findButtonByText(container, /Create Sub-Topic/i);
    await act(async () => {
      submitBtn!.click();
    });

    expect(onAddSubTopic).not.toHaveBeenCalled();
    expect(container.textContent).toMatch(/already exists in this topic/i);
  });

  it("preserves user-changed selectedTopicId when chapters prop updates after saving", async () => {
    const baseChapters = makeChapters();
    baseChapters[0].topics.push({
      id: "top_guhil",
      chapterId: "ch_raj",
      subjectId: "sub_hist",
      number: 2,
      title: "Guhil",
      hindiTitle: "गुहिल",
      subTopics: [],
      questions: [],
    });

    const onAddSubTopic = vi.fn().mockResolvedValue(undefined);

    await act(async () => {
      root.render(
        <AddSubTopicModal
          subjects={subjects}
          chapters={baseChapters}
          initialSubjectId="sub_hist"
          initialChapterId="ch_raj"
          initialTopicId="top_chauhan"
          onAddSubTopic={onAddSubTopic}
          onClose={vi.fn()}
        />
      );
    });

    const topicSelect = container.querySelector<HTMLSelectElement>("#select-subtopic-topic");
    expect(topicSelect?.value).toBe("top_chauhan");

    await act(async () => {
      setInputValue(topicSelect!, "top_guhil");
    });
    expect(topicSelect?.value).toBe("top_guhil");

    const titleInput = container.querySelector<HTMLInputElement>('input[placeholder*="e.g. RPSC PYQ" i]');
    await act(async () => {
      setInputValue(titleInput!, "Mewar PYQ");
    });

    const submitBtn = findButtonByText(container, /Create Sub-Topic/i);
    await act(async () => {
      submitBtn!.click();
    });

    expect(onAddSubTopic).toHaveBeenCalledWith(
      "top_guhil",
      expect.objectContaining({ topicId: "top_guhil", title: "Mewar PYQ" })
    );

    const updatedChapters = makeChapters();
    updatedChapters[0].topics.push({
      id: "top_guhil",
      chapterId: "ch_raj",
      subjectId: "sub_hist",
      number: 2,
      title: "Guhil",
      hindiTitle: "गुहिल",
      subTopics: [
        {
          id: "st_new",
          topicId: "top_guhil",
          chapterId: "ch_raj",
          subjectId: "sub_hist",
          number: 1,
          title: "Mewar PYQ",
          hindiTitle: "Mewar PYQ",
          questions: [],
        },
      ],
      questions: [],
    });

    await act(async () => {
      root.render(
        <AddSubTopicModal
          subjects={subjects}
          chapters={updatedChapters}
          initialSubjectId="sub_hist"
          initialChapterId="ch_raj"
          initialTopicId="top_chauhan"
          onAddSubTopic={onAddSubTopic}
          onClose={vi.fn()}
        />
      );
    });

    const topicSelectAfter = container.querySelector<HTMLSelectElement>("#select-subtopic-topic");
    expect(topicSelectAfter?.value).toBe("top_guhil");
  });
});

describe("AdminSyllabusSection Sub-Topic Tree, Tab, Reorder, Edit, Delete & + Qs", () => {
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

  it("renders Sub-Topics inside Tree view with counts, + Sub-Topic, + Qs (with subtopicId), edit, reorder, and safe delete", async () => {
    const onShowAddSubTopic = vi.fn();
    const onShowAddQuestions = vi.fn();
    const promptDeleteSubTopic = vi.fn();
    const onEditSubTopic = vi.fn();
    const onStoreUpdated = vi.fn();
    const setSyllabusViewTab = vi.fn();

    const store: UserQuestionsStore = {
      customSubjects: subjects,
      customChapters: makeChapters(),
      customTopics: [],
      customSubTopics: makeChapters()[0].topics[0].subTopics,
      customQuestions: [],
    };

    await act(async () => {
      root.render(
        <AdminSyllabusSection
          subjects={subjects}
          chapters={makeChapters()}
          questionsStore={store}
          onStoreUpdated={onStoreUpdated}
          onShowAddSubject={vi.fn()}
          onShowAddChapter={vi.fn()}
          onShowAddTopic={vi.fn()}
          onShowAddSubTopic={onShowAddSubTopic}
          onShowAddQuestions={onShowAddQuestions}
          onShowManageSyllabus={vi.fn()}
          onShowManageExamCategories={vi.fn()}
          promptDeleteSubject={vi.fn()}
          promptDeleteChapter={vi.fn()}
          promptDeleteTopic={vi.fn()}
          promptDeleteSubTopic={promptDeleteSubTopic}
          onEditSubTopic={onEditSubTopic}
          isDeletingCloud={false}
          syllabusViewTab="tree"
          setSyllabusViewTab={setSyllabusViewTab}
        />
      );
    });

    // Sub-Topics tab button exists
    const subTopicsTabBtn = findButtonByText(container, /Sub-Topics \(2\)/i);
    expect(subTopicsTabBtn).toBeTruthy();

    // Expand Subject -> Chapter -> Topic in tree
    const subjTitle = Array.from(container.querySelectorAll("h3")).find((h) =>
      h.textContent?.includes("Rajasthan History")
    );
    expect(subjTitle).toBeTruthy();
    await act(async () => {
      subjTitle!.click();
    });

    const chapTitle = Array.from(container.querySelectorAll("p")).find((p) =>
      p.textContent?.includes("Rajvansh")
    );
    expect(chapTitle).toBeTruthy();
    await act(async () => {
      chapTitle!.click();
    });

    // Click + Sub-Topic on Topic node
    const addSubTopicBtn = findButtonByText(container, /\+ Sub-Topic/i);
    expect(addSubTopicBtn).toBeTruthy();
    await act(async () => {
      addSubTopicBtn!.click();
    });
    expect(onShowAddSubTopic).toHaveBeenCalledWith("sub_hist", "ch_raj", "top_chauhan");

    // Expand Topic to show nested Sub-Topics
    const expandTopicBtn = container.querySelector<HTMLButtonElement>('button[title="Expand Sub-Topics"]');
    expect(expandTopicBtn).toBeTruthy();
    await act(async () => {
      expandTopicBtn!.click();
    });

    expect(container.textContent).toContain("Ajmer Chauhans");
    expect(container.textContent).toContain("Ranthambore Chauhans");
    expect(container.textContent).toContain("1 Qs");

    // Click + Qs on first Sub-Topic -> must pass subtopicId
    const addSubQsBtn = container.querySelector<HTMLButtonElement>('button[title="Add MCQs to this Sub-Topic"]');
    expect(addSubQsBtn).toBeTruthy();
    await act(async () => {
      addSubQsBtn!.click();
    });
    expect(onShowAddQuestions).toHaveBeenCalledWith("ch_raj", "top_chauhan", "sub_hist", "paste", "st_existing");

    // Inline Edit Sub-Topic
    const editSubBtn = container.querySelector<HTMLButtonElement>('button[title="Rename Sub-Topic"]');
    expect(editSubBtn).toBeTruthy();
    await act(async () => {
      editSubBtn!.click();
    });
    expect(container.textContent).toContain("Edit Sub-Topic");
    const quickEditInput = container.querySelector<HTMLInputElement>('input[placeholder="e.g. Physical Geography of Rajasthan"]');
    expect(quickEditInput).toBeTruthy();
    await act(async () => {
      setInputValue(quickEditInput!, "Ajmer Chauhan Dynasty");
    });
    const saveChangesBtn = findButtonByText(container, /Save Changes/i);
    await act(async () => {
      saveChangesBtn!.click();
    });
    expect(onEditSubTopic).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "st_existing",
        title: "Ajmer Chauhan Dynasty",
      })
    );

    // Move Sub-Topic Down
    const moveDownBtn = container.querySelector<HTMLButtonElement>('button[title="Move Sub-Topic Down"]');
    expect(moveDownBtn).toBeTruthy();
    await act(async () => {
      moveDownBtn!.click();
    });
    expect(onStoreUpdated).toHaveBeenCalled();

    // Safe Delete Sub-Topic
    const deleteSubBtn = container.querySelector<HTMLButtonElement>('button[title="Delete Sub-Topic"]');
    expect(deleteSubBtn).toBeTruthy();
    await act(async () => {
      deleteSubBtn!.click();
    });
    expect(promptDeleteSubTopic).toHaveBeenCalledWith("st_existing", "Ajmer Chauhans", "top_chauhan");
  });

  it("renders flat Sub-Topics tab with question counts and actions", async () => {
    const onShowAddQuestions = vi.fn();
    const promptDeleteSubTopic = vi.fn();

    await act(async () => {
      root.render(
        <AdminSyllabusSection
          subjects={subjects}
          chapters={makeChapters()}
          onShowAddSubject={vi.fn()}
          onShowAddChapter={vi.fn()}
          onShowAddTopic={vi.fn()}
          onShowAddSubTopic={vi.fn()}
          onShowAddQuestions={onShowAddQuestions}
          onShowManageSyllabus={vi.fn()}
          onShowManageExamCategories={vi.fn()}
          promptDeleteSubject={vi.fn()}
          promptDeleteChapter={vi.fn()}
          promptDeleteTopic={vi.fn()}
          promptDeleteSubTopic={promptDeleteSubTopic}
          isDeletingCloud={false}
          syllabusViewTab="subtopics"
          setSyllabusViewTab={vi.fn()}
        />
      );
    });

    expect(container.textContent).toContain("Ajmer Chauhans");
    expect(container.textContent).toContain("Ranthambore Chauhans");
    expect(container.textContent).toContain("1 Questions");

    const addQsBtn = container.querySelector<HTMLButtonElement>('button[title="Add MCQs to this Sub-Topic"]');
    expect(addQsBtn).toBeTruthy();
    await act(async () => {
      addQsBtn!.click();
    });
    expect(onShowAddQuestions).toHaveBeenCalledWith("ch_raj", "top_chauhan", "sub_hist", "paste", "st_existing");
  });

  it("renders separate quick-add buttons under Syllabus Management with smart drill-down auto-select", async () => {
    const onShowAddSubject = vi.fn();
    const onShowAddChapter = vi.fn();
    const onShowAddTopic = vi.fn();
    const onShowAddSubTopic = vi.fn();

    await act(async () => {
      root.render(
        <AdminSyllabusSection
          subjects={subjects}
          chapters={makeChapters()}
          onShowAddSubject={onShowAddSubject}
          onShowAddChapter={onShowAddChapter}
          onShowAddTopic={onShowAddTopic}
          onShowAddSubTopic={onShowAddSubTopic}
          onShowManageSyllabus={vi.fn()}
          onShowManageExamCategories={vi.fn()}
          promptDeleteSubject={vi.fn()}
          promptDeleteChapter={vi.fn()}
          promptDeleteTopic={vi.fn()}
          promptDeleteSubTopic={vi.fn()}
          isDeletingCloud={false}
          syllabusViewTab="tree"
          setSyllabusViewTab={vi.fn()}
        />
      );
    });

    const addSubjectBtn = findButtonByText(container, /^Add Subject$/i);
    const addChapterBtn = findButtonByText(container, /^Add Chapter$/i);
    const addTopicBtn = findButtonByText(container, /^Add Topic$/i);
    const addSubTopicBtn = findButtonByText(container, /^Add Sub-Topic$/i);

    expect(addSubjectBtn).toBeTruthy();
    expect(addChapterBtn).toBeTruthy();
    expect(addTopicBtn).toBeTruthy();
    expect(addSubTopicBtn).toBeTruthy();

    // At root level
    await act(async () => {
      addSubjectBtn!.click();
      addChapterBtn!.click();
      addTopicBtn!.click();
      addSubTopicBtn!.click();
    });

    expect(onShowAddSubject).toHaveBeenCalledTimes(1);
    expect(onShowAddChapter).toHaveBeenLastCalledWith(undefined);
    expect(onShowAddTopic).toHaveBeenLastCalledWith(undefined, undefined);
    expect(onShowAddSubTopic).toHaveBeenLastCalledWith(undefined, undefined, undefined);

    // Drill down: Subject -> Chapter -> Topic
    const subjTitle = Array.from(container.querySelectorAll("h3")).find((h) =>
      h.textContent?.includes("Rajasthan History")
    );
    await act(async () => {
      subjTitle!.click();
    });

    const chapTitle = Array.from(container.querySelectorAll("p")).find((p) =>
      p.textContent?.includes("Rajvansh")
    );
    await act(async () => {
      chapTitle!.click();
    });

    const topTitle = Array.from(container.querySelectorAll("p")).find((p) =>
      p.textContent?.includes("Chauhan")
    );
    await act(async () => {
      topTitle!.click();
    });

    await act(async () => {
      addChapterBtn!.click();
      addTopicBtn!.click();
      addSubTopicBtn!.click();
    });

    expect(onShowAddChapter).toHaveBeenLastCalledWith("sub_hist");
    expect(onShowAddTopic).toHaveBeenLastCalledWith("sub_hist", "ch_raj");
    expect(onShowAddSubTopic).toHaveBeenLastCalledWith("sub_hist", "ch_raj", "top_chauhan");
  });
});

describe("AdminTab safe Sub-Topic delete dialog preserves MCQs", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("shows English confirmation stating MCQs remain safely in parent Topic and detaches subtopicId on confirm", async () => {
    window.history.replaceState({}, "", "/?section=syllabus");
    const chapters = makeChapters();
    const initialStore: UserQuestionsStore = {
      customSubjects: subjects,
      customChapters: chapters,
      customTopics: [],
      customSubTopics: chapters[0].topics[0].subTopics,
      customQuestions: [
        {
          id: "q_1",
          text: "Who founded Ajmer?",
          options: ["Ajayraj", "Arnoraj", "Vigraharaj", "Prithviraj"],
          correctIndex: 0,
          explanation: "Ajayraj founded Ajmer.",
          chapterId: "ch_raj",
          topicId: "top_chauhan",
          subtopicId: "st_existing",
        },
      ],
    };
    const onStoreUpdated = vi.fn();

    await act(async () => {
      root.render(
        <AdminTab
          userProfile={{ uid: "admin1", name: "Admin", email: "admin@disha.app", role: "super_admin", isPremium: true } as any}
          initialSection="syllabus"
          subjects={subjects}
          chapters={chapters}
          questionsStore={initialStore}
          onStoreUpdated={onStoreUpdated}
          onShowAddSubject={vi.fn()}
          onShowAddChapter={vi.fn()}
          onShowAddTopic={vi.fn()}
          onShowAddSubTopic={vi.fn()}
          onShowManageSyllabus={vi.fn()}
          onShowAddQuestions={vi.fn()}
          onShowManageQuestions={vi.fn()}
          onShowManageExamCategories={vi.fn()}
        />
      );
    });

    // Wait for lazy AdminSyllabusSection inside Suspense
    for (let i = 0; i < 20; i++) {
      if (findButtonByText(container, /Sub-Topics/i)) break;
      await act(async () => {
        await new Promise((r) => setTimeout(r, 30));
      });
    }

    const subTopicsTabBtn = findButtonByText(container, /Sub-Topics/i);
    expect(subTopicsTabBtn).toBeTruthy();
    await act(async () => {
      subTopicsTabBtn!.click();
    });

    const deleteSubBtn = container.querySelector<HTMLButtonElement>('button[title="Delete Sub-Topic"]');
    expect(deleteSubBtn).toBeTruthy();
    await act(async () => {
      deleteSubBtn!.click();
    });

    // ConfirmDialog message must clearly explain MCQs are preserved
    expect(container.textContent).toMatch(/MCQs.*remain|not.*delete.*MCQs|safely.*parent Topic/i);

    const confirmBtn = findButtonByText(container, /Confirm Delete/i);
    expect(confirmBtn).toBeTruthy();
    await act(async () => {
      confirmBtn!.click();
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(deleteSubTopicFromSupabaseMock).toHaveBeenCalledWith("st_existing");
    expect(onStoreUpdated).toHaveBeenCalled();
    const updatedStore: UserQuestionsStore = onStoreUpdated.mock.calls[onStoreUpdated.mock.calls.length - 1][0];
    expect(updatedStore.customSubTopics?.some((st) => st.id === "st_existing")).toBe(false);
    // Question q_1 must still exist with subtopicId detached
    const preservedQ = updatedStore.customQuestions.find((q) => q.id === "q_1");
    expect(preservedQ).toBeTruthy();
    expect(preservedQ?.subtopicId).toBeUndefined();
  });
});
