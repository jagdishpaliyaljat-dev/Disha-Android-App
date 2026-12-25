// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, afterEach } from "vitest";
import type { Chapter, Question, Subject } from "../src/types";
import {
  YEAR_FILTER_ALL,
  YEAR_FILTER_NONE,
  buildQuestionYearsMap,
  extractQuestionYears,
  formatQuestionYearBadge,
  getQuestionYearCounts,
  matchesYearFilter,
} from "../src/utils/questionYearFilter";
import { InlineQuestionBankExplorer } from "../src/components/admin/InlineQuestionBankExplorer";
import { ManageQuestionsModal } from "../src/components/ManageQuestionsModal";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const fetchQuestionsByTopicMock = vi.fn().mockResolvedValue([]);

vi.mock("../src/utils/supabaseSyncService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/utils/supabaseSyncService")>();
  return {
    ...actual,
    fetchQuestionsByTopic: (...args: any[]) => fetchQuestionsByTopicMock(...args),
  };
});

// Simplify react-window List in jsdom so VirtualizedQuestionList renders all rows deterministically
vi.mock("react-window", () => ({
  useDynamicRowHeight: () => 280,
  List: ({ rowCount, rowComponent: Row, rowProps }: any) =>
    React.createElement(
      "div",
      { "data-testid": "mock-virtual-list" },
      Array.from({ length: rowCount }, (_, index) =>
        React.createElement(Row, {
          key: index,
          index,
          style: {},
          ariaAttributes: { "aria-posinset": index + 1, "aria-setsize": rowCount, role: "listitem" },
          ...rowProps,
        })
      )
    ),
}));

const mountedRoots: Array<{ root: ReactDOM.Root; container: HTMLDivElement }> = [];

function renderElement(element: React.ReactElement): HTMLDivElement {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = ReactDOM.createRoot(container);
  act(() => {
    root.render(element);
  });
  mountedRoots.push({ root, container });
  return container;
}

afterEach(() => {
  while (mountedRoots.length > 0) {
    const entry = mountedRoots.pop()!;
    act(() => {
      entry.root.unmount();
    });
    entry.container.remove();
  }
  vi.clearAllMocks();
});

function makeQuestion(overrides: Partial<Question>): Question {
  return {
    id: overrides.id || "q_default",
    chapterId: overrides.chapterId || "ch_raj",
    topicId: overrides.topicId || "top_chauhan",
    text: overrides.text || "Sample question text",
    options: overrides.options || ["A", "B", "C", "D"],
    correctIndex: overrides.correctIndex ?? 0,
    explanation: overrides.explanation || "",
    ...overrides,
  };
}

const sampleSubjects: Subject[] = [
  { id: "sub_hist", name: "History", hindiName: "इतिहास" },
];

function makeSampleChapters(): Chapter[] {
  const questions: Question[] = [
    makeQuestion({
      id: "q_2024",
      text: "Question from 2024 exam",
      year: "2024",
      subtopicId: "st_rpsc",
    }),
    makeQuestion({
      id: "q_2023_a",
      text: "Alpha 2023 Rajasthan question",
      examYear: 2023,
      subtopicId: "st_rssb",
    }),
    makeQuestion({
      id: "q_2023_b",
      text: "Beta question (RAS Pre 2023, Patwar 2021)",
    }),
    makeQuestion({
      id: "q_devanagari",
      text: "Devanagari year question",
      year: "२०२२",
    }),
    makeQuestion({
      id: "q_noyear",
      text: "Question without any year",
    }),
  ];

  return [
    {
      id: "ch_raj",
      subjectId: "sub_hist",
      number: 1,
      title: "Rajasthan History",
      hindiTitle: "राजस्थान इतिहास",
      topics: [
        {
          id: "top_chauhan",
          chapterId: "ch_raj",
          title: "Chauhan Dynasty",
          hindiTitle: "चौहान वंश",
          subTopics: [
            { id: "st_rpsc", topicId: "top_chauhan", title: "RPSC PYQ" },
            { id: "st_rssb", topicId: "top_chauhan", title: "RSSB PYQ" },
          ],
          questions,
        },
        {
          id: "top_target",
          chapterId: "ch_raj",
          title: "Mewar Dynasty",
          hindiTitle: "मेवाड़ वंश",
          subTopics: [
            { id: "st_target_sub", topicId: "top_target", title: "Mewar PYQ" },
          ],
          questions: [],
        },
      ],
    },
  ];
}

function findButton(container: HTMLElement, textIncludes: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll("button")).find((b) =>
    b.textContent?.includes(textIncludes)
  ) as HTMLButtonElement | undefined;
}

describe("questionYearFilter utility", () => {
  it("extracts years from year, examYear, examHistory, comma strings, Devanagari digits, and text fallback", () => {
    expect(extractQuestionYears(makeQuestion({ id: "1", year: "2024" }))).toEqual(["2024"]);
    expect(extractQuestionYears(makeQuestion({ id: "2", year: 2021 }))).toEqual(["2021"]);
    expect(extractQuestionYears(makeQuestion({ id: "3", examYear: "2023" }))).toEqual(["2023"]);
    expect(extractQuestionYears(makeQuestion({ id: "4", year: "2018, 2022, 2018" }))).toEqual(["2022", "2018"]);
    expect(extractQuestionYears(makeQuestion({ id: "5", year: "२०२३" }))).toEqual(["2023"]);
    expect(
      extractQuestionYears(
        makeQuestion({
          id: "6",
          examHistory: [
            { examName: "RAS Pre", year: 2018 },
            { examName: "CET", year: "२०२४" },
          ],
        })
      )
    ).toEqual(["2024", "2018"]);
    expect(
      extractQuestionYears(
        makeQuestion({
          id: "7",
          text: "Which fort? (RAS Pre 2019, Patwar 2021)",
        })
      )
    ).toEqual(["2021", "2019"]);
    expect(extractQuestionYears(makeQuestion({ id: "8", text: "Plain question" }))).toEqual([]);
  });

  it("computes newest-first counts including multi-year and no-year tallies", () => {
    const qs = [
      makeQuestion({ id: "a", year: "2021" }),
      makeQuestion({ id: "b", text: "Multi (RAS Pre 2023, Patwar 2021)" }),
      makeQuestion({ id: "c", examYear: 2024 }),
      makeQuestion({ id: "d", text: "No year here" }),
    ];
    const map = buildQuestionYearsMap(qs);
    const result = getQuestionYearCounts(qs, map);
    expect(result).toEqual({
      years: [
        { year: "2024", count: 1 },
        { year: "2023", count: 1 },
        { year: "2021", count: 2 },
      ],
      noYearCount: 1,
    });
  });

  it("matches all, specific year, and __no_year__ filters and formats badges", () => {
    const multi = makeQuestion({ id: "m", text: "Q (RAS 2023, VDO 2021)" });
    const none = makeQuestion({ id: "n", text: "No year" });
    const map = buildQuestionYearsMap([multi, none]);

    expect(matchesYearFilter(multi, YEAR_FILTER_ALL, map)).toBe(true);
    expect(matchesYearFilter(multi, "2023", map)).toBe(true);
    expect(matchesYearFilter(multi, "2021", map)).toBe(true);
    expect(matchesYearFilter(multi, "2024", map)).toBe(false);
    expect(matchesYearFilter(multi, YEAR_FILTER_NONE, map)).toBe(false);
    expect(matchesYearFilter(none, YEAR_FILTER_NONE, map)).toBe(true);

    expect(formatQuestionYearBadge(map.get("m"))).toBe("2023 +1");
    expect(formatQuestionYearBadge(["2024"])).toBe("2024");
    expect(formatQuestionYearBadge([])).toBeNull();
  });
});

describe("InlineQuestionBankExplorer year filter & bulk move", () => {
  it("shows year pills, year badges, filters by year/No Year, and triggers one-click Move Year", async () => {
    const chapters = makeSampleChapters();
    const onBulkMoveQuestions = vi.fn().mockResolvedValue(undefined);

    const container = renderElement(
      React.createElement(InlineQuestionBankExplorer, {
        subjects: sampleSubjects,
        chapters,
        totalQuestionsCount: 5,
        onEditQuestion: vi.fn(),
        onDeleteQuestion: vi.fn(),
        onBulkDeleteQuestions: vi.fn(),
        onBulkMoveQuestions,
      })
    );

    // Drill down: Subject -> Chapter -> Topic
    act(() => findButton(container, "इतिहास")!.click());
    act(() => findButton(container, "Rajasthan History")!.click());
    act(() => findButton(container, "Chauhan Dynasty")!.click());

    expect(container.textContent).toContain("All Years (5)");
    expect(container.textContent).toContain("2024 (1)");
    expect(container.textContent).toContain("2023 (2)");
    expect(container.textContent).toContain("2022 (1)");
    expect(container.textContent).toContain("2021 (1)");
    expect(container.textContent).toContain("No Year (1)");
    expect(container.textContent).toContain("2023 +1");

    // Select a question under All Years, then switch to 2023 — selection should reset safely
    const firstCheckbox = container.querySelector('button[title="Select question"]') as HTMLButtonElement;
    act(() => firstCheckbox.click());
    expect(container.textContent).toContain("1 selected");

    act(() => findButton(container, "2023 (2)")!.click());
    expect(container.textContent).not.toContain("1 selected");
    expect(container.textContent).toContain("Alpha 2023 Rajasthan question");
    expect(container.textContent).toContain("Beta question");
    expect(container.textContent).not.toContain("Question from 2024 exam");
    expect(container.textContent).not.toContain("Question without any year");

    // Click one-click "Move 2023 (2)"
    const moveYearBtn = findButton(container, "Move 2023 (2)")!;
    expect(moveYearBtn).toBeTruthy();
    act(() => moveYearBtn.click());

    // Dialog should be open for 2 questions
    const dialog = container.querySelector('[role="dialog"]')!;
    expect(dialog).toBeTruthy();
    expect(dialog.textContent).toContain("Move 2 Questions");

    // Choose target topic Mewar Dynasty and confirm
    const topicSelect = dialog.querySelector('select[aria-label="Target Topic"]') as HTMLSelectElement;
    act(() => {
      topicSelect.value = "top_target";
      topicSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const confirmBtn = findButton(dialog as HTMLElement, "Confirm Move (2)")!;
    await act(async () => {
      confirmBtn.click();
    });

    expect(onBulkMoveQuestions).toHaveBeenCalledTimes(1);
    const [movedIds, targetChapterId, targetTopicId] = onBulkMoveQuestions.mock.calls[0];
    expect(new Set(movedIds)).toEqual(new Set(["q_2023_a", "q_2023_b"]));
    expect(targetChapterId).toBe("ch_raj");
    expect(targetTopicId).toBe("top_target");

    // Also test No Year filter
    act(() => findButton(container, "No Year (1)")!.click());
    expect(container.textContent).toContain("Question without any year");
    expect(container.textContent).not.toContain("Question from 2024 exam");
  });

  it("matches q.text in search (regression test for q.question bug)", async () => {
    vi.useFakeTimers();
    try {
      const chapters = makeSampleChapters();
      const container = renderElement(
        React.createElement(InlineQuestionBankExplorer, {
          subjects: sampleSubjects,
          chapters,
          totalQuestionsCount: 5,
          onBulkMoveQuestions: vi.fn(),
        })
      );

      act(() => findButton(container, "इतिहास")!.click());
      act(() => findButton(container, "Rajasthan History")!.click());
      act(() => findButton(container, "Chauhan Dynasty")!.click());

      const searchInput = container.querySelector(
        'input[placeholder*="Search question text"]'
      ) as HTMLInputElement;
      act(() => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
        setter.call(searchInput, "Devanagari");
        searchInput.dispatchEvent(new Event("input", { bubbles: true }));
        searchInput.dispatchEvent(new Event("change", { bubbles: true }));
        vi.advanceTimersByTime(250);
      });

      expect(container.textContent).toContain("Devanagari year question");
      expect(container.textContent).not.toContain("Question from 2024 exam");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps lazy-fetched questions visible with updated subtopicId on intra-topic move", async () => {
    const fetchedQs: Question[] = [
      makeQuestion({ id: "q_lazy_2023", text: "Lazy fetched 2023 Q", year: "2023" }),
      makeQuestion({ id: "q_lazy_2024", text: "Lazy fetched 2024 Q", year: "2024" }),
    ];
    fetchQuestionsByTopicMock.mockResolvedValueOnce(fetchedQs);

    const chapters: Chapter[] = [
      {
        id: "ch_raj",
        subjectId: "sub_hist",
        number: 1,
        title: "Rajasthan History",
        hindiTitle: "राजस्थान इतिहास",
        topics: [
          {
            id: "top_lazy",
            chapterId: "ch_raj",
            title: "Lazy Topic",
            hindiTitle: "लेज़ी टॉपिक",
            subTopics: [
              { id: "st_a", topicId: "top_lazy", title: "Sub A" },
              { id: "st_b", topicId: "top_lazy", title: "Sub B" },
            ],
            questions: [],
          },
        ],
      },
    ];

    const onBulkMoveQuestions = vi.fn().mockResolvedValue(undefined);
    const container = renderElement(
      React.createElement(InlineQuestionBankExplorer, {
        subjects: sampleSubjects,
        chapters,
        totalQuestionsCount: 2,
        onBulkMoveQuestions,
      })
    );

    act(() => findButton(container, "इतिहास")!.click());
    act(() => findButton(container, "Rajasthan History")!.click());
    await act(async () => {
      findButton(container, "Lazy Topic")!.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Lazy fetched 2023 Q");
    expect(container.textContent).toContain("Sub A (0)");

    // Filter to 2023 and move it into Sub A inside the same topic
    act(() => findButton(container, "2023 (1)")!.click());
    act(() => findButton(container, "Move 2023 (1)")!.click());

    const dialog = container.querySelector('[role="dialog"]') as HTMLElement;
    const subSelect = dialog.querySelector('select[aria-label="Target Sub-Topic"]') as HTMLSelectElement;
    act(() => {
      subSelect.value = "st_a";
      subSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });

    await act(async () => {
      findButton(dialog, "Confirm Move (1)")!.click();
    });

    expect(onBulkMoveQuestions).toHaveBeenCalledWith(["q_lazy_2023"], "ch_raj", "top_lazy", "st_a");
    // Question remains in topicFetchedQuestions and now counts under Sub A!
    expect(container.textContent).toContain("Sub A (1)");
    expect(container.textContent).toContain("Lazy fetched 2023 Q");
  });
});

describe("ManageQuestionsModal year filter & bulk move", () => {
  it("filters by year alongside sub-topic pills and triggers Move Year with exact IDs", async () => {
    const chapters = makeSampleChapters();
    const onBulkMoveQuestions = vi.fn().mockResolvedValue(undefined);

    const container = renderElement(
      React.createElement(ManageQuestionsModal, {
        chapters,
        onClose: vi.fn(),
        onEditQuestion: vi.fn(),
        onDeleteQuestion: vi.fn(),
        onBulkDeleteQuestions: vi.fn(),
        onBulkMoveQuestions,
      })
    );

    // Click into Chauhan topic
    act(() => findButton(container, "Chauhan")!.click());

    // Existing sub-topic pills preserved
    expect(container.textContent).toContain("All Sub-Topics (5)");
    // Year pills shown
    expect(container.textContent).toContain("All Years (5)");
    expect(container.textContent).toContain("2023 (2)");
    expect(container.textContent).toContain("2024 (1)");
    expect(container.textContent).toContain("No Year (1)");

    // Filter to 2023
    act(() => findButton(container, "2023 (2)")!.click());
    expect(container.textContent).toContain("Filtered MCQs: 2");
    expect(container.textContent).toContain("Alpha 2023 Rajasthan question");
    expect(container.textContent).toContain("Beta question");
    expect(container.textContent).not.toContain("Question from 2024 exam");

    // Combine with Sub-Topic filter "RSSB PYQ" (contains q_2023_a)
    act(() => findButton(container, "RSSB PYQ")!.click());
    expect(container.textContent).toContain("Filtered MCQs: 1");
    expect(container.textContent).toContain("2023 (1)");

    // Click Move 2023 (1)
    act(() => findButton(container, "Move 2023 (1)")!.click());
    const dialog = container.querySelector('[role="dialog"]') as HTMLElement;
    const topicSelect = dialog.querySelector('select[aria-label="Target Topic"]') as HTMLSelectElement;
    act(() => {
      topicSelect.value = "top_target";
      topicSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      findButton(dialog, "Confirm Move (1)")!.click();
    });

    expect(onBulkMoveQuestions).toHaveBeenCalledWith(["q_2023_a"], "ch_raj", "top_target", undefined);
  });
});
