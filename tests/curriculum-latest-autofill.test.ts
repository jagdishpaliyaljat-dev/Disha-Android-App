// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  getLatestTopicForChapter,
  getLatestSubTopicForTopic,
} from "../src/utils/curriculumLatestHelper";
import { ExcelCsvQuestionImporter } from "../src/components/admin/ExcelCsvQuestionImporter";
import type { Chapter, Subject, SubTopic, Topic } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../src/utils/adminToast", () => ({
  triggerAdminToast: vi.fn(),
}));

describe("curriculumLatestHelper", () => {
  it("picks the topic with the highest serial number and its latest sub-topic", () => {
    const topics: Topic[] = [
      { id: "t-1", chapterId: "ch-1", subjectId: "sub-1", title: "Old Topic", hindiTitle: "पुराना", number: 1, questions: [] },
      {
        id: "t-3",
        chapterId: "ch-1",
        subjectId: "sub-1",
        title: "Latest Topic",
        hindiTitle: "नया",
        number: 3,
        questions: [],
        subTopics: [
          { id: "st-1", topicId: "t-3", chapterId: "ch-1", subjectId: "sub-1", title: "Sub 1", hindiTitle: "उप 1", number: 1, questions: [] },
          { id: "st-2", topicId: "t-3", chapterId: "ch-1", subjectId: "sub-1", title: "Sub 2", hindiTitle: "उप 2", number: 2, questions: [] },
        ],
      },
      { id: "t-2", chapterId: "ch-1", subjectId: "sub-1", title: "Mid Topic", hindiTitle: "मध्य", number: 2, questions: [] },
    ];

    const latestTopic = getLatestTopicForChapter(topics);
    expect(latestTopic?.id).toBe("t-3");

    const extraSubs: SubTopic[] = [
      { id: "st-3", topicId: "t-3", chapterId: "ch-1", subjectId: "sub-1", title: "Sub 3", hindiTitle: "उप 3", number: 3, questions: [] },
    ];
    const latestSub = getLatestSubTopicForTopic(latestTopic, extraSubs);
    expect(latestSub?.id).toBe("st-3");
  });

  it("returns undefined when chapter has no topics or topic has no sub-topics", () => {
    expect(getLatestTopicForChapter([])).toBeUndefined();
    const t: Topic = { id: "t-empty", chapterId: "ch-1", subjectId: "sub-1", title: "Empty", hindiTitle: "खाली", number: 1, questions: [] };
    expect(getLatestSubTopicForTopic(t)).toBeUndefined();
  });
});

describe("ExcelCsvQuestionImporter auto-fills latest topic and sub-topic on chapter change", () => {
  let container: HTMLDivElement | null = null;
  let root: ReactDOM.Root | null = null;

  afterEach(() => {
    if (root) {
      act(() => root!.unmount());
      root = null;
    }
    if (container) {
      container.remove();
      container = null;
    }
  });

  it("selects latest topic and latest sub-topic when chapter changes", () => {
    const subjects: Subject[] = [
      { id: "sub-1", name: "History", hindiName: "इतिहास", description: "", icon: "book", color: "#000", order: 1 },
    ];
    const chapters: Chapter[] = [
      {
        id: "ch-1",
        subjectId: "sub-1",
        number: 1,
        title: "Chapter 1",
        hindiTitle: "अध्याय 1",
        topics: [
          { id: "t-1-1", chapterId: "ch-1", subjectId: "sub-1", title: "T1.1", hindiTitle: "T1.1", number: 1, questions: [] },
        ],
      },
      {
        id: "ch-2",
        subjectId: "sub-1",
        number: 2,
        title: "Chapter 2",
        hindiTitle: "अध्याय 2",
        topics: [
          { id: "t-2-1", chapterId: "ch-2", subjectId: "sub-1", title: "T2.1", hindiTitle: "T2.1", number: 1, questions: [] },
          {
            id: "t-2-2",
            chapterId: "ch-2",
            subjectId: "sub-1",
            title: "T2.2 Latest",
            hindiTitle: "T2.2 नया",
            number: 2,
            questions: [],
            subTopics: [
              { id: "st-2-1", topicId: "t-2-2", chapterId: "ch-2", subjectId: "sub-1", title: "Sub 2.1", hindiTitle: "उप 2.1", number: 1, questions: [] },
              { id: "st-2-2", topicId: "t-2-2", chapterId: "ch-2", subjectId: "sub-1", title: "Sub 2.2 Latest", hindiTitle: "उप 2.2 नया", number: 2, questions: [] },
            ],
          },
        ],
      },
    ];

    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);

    act(() => {
      root!.render(
        React.createElement(ExcelCsvQuestionImporter, {
          subjects,
          chapters,
          onImportQuestions: vi.fn(),
        })
      );
    });

    const selects = container.querySelectorAll("select");
    // selects: [0]=subject, [1]=chapter, [2]=topic, [3]=sub-topic
    const chapterSelect = selects[1] as HTMLSelectElement;
    expect(chapterSelect.value).toBe("ch-1");

    act(() => {
      chapterSelect.value = "ch-2";
      chapterSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const updatedSelects = container.querySelectorAll("select");
    const topicSelect = updatedSelects[2] as HTMLSelectElement;
    const subTopicSelect = updatedSelects[3] as HTMLSelectElement;

    expect(topicSelect.value).toBe("t-2-2");
    expect(subTopicSelect.value).toBe("st-2-2");

    // Switching back to ch-1 (no sub-topics) clears sub-topic cleanly
    act(() => {
      chapterSelect.value = "ch-1";
      chapterSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const finalSelects = container.querySelectorAll("select");
    expect((finalSelects[2] as HTMLSelectElement).value).toBe("t-1-1");
    expect((finalSelects[3] as HTMLSelectElement).value).toBe("");
  });
});
