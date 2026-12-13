// @vitest-environment jsdom
// tests/subtopics-student-ui.test.tsx
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { TopicsTab } from "../src/components/TopicsTab";
import { TopicInteractionModal } from "../src/components/TopicInteractionModal";
import { ChapterDetailView } from "../src/components/ChapterDetailView";
import { QuestionsProvider } from "../src/context/QuestionsContext";
import { ProgressProvider } from "../src/context/ProgressContext";
import type { Chapter, Subject } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../src/services/payment/premiumConfigService", () => ({
  isVipProgramEnabled: () => true,
}));
vi.mock("../src/services/payment/featureAccessService", () => ({
  canAccess: () => ({ allowed: true }),
  consumeFeatureQuota: vi.fn().mockResolvedValue(undefined),
  trackFeatureUsage: vi.fn().mockResolvedValue(undefined),
}));
// jsdom has no rAF loop (pretendToBeVisual off), so AnimatedCount would
// freeze at 0. Reduced-motion makes it render the final value immediately.
vi.mock("motion/react", async (importOriginal) => {
  const actual: any = await importOriginal();
  return { ...actual, useReducedMotion: () => true };
});

vi.mock("../src/utils/userProfileStorage", () => ({
  loadUserProfile: () => ({ uid: "u1", isPremium: false, role: "student" }),
  isUserAdmin: () => false,
  isProfileAuthenticated: () => true,
}));

const subjects: Subject[] = [{ id: "sub_hist", name: "Rajasthan History", hindiName: "राजस्थान इतिहास" }];

const makeChapters = (withUnassigned: boolean, topicPremium = false): Chapter[] => [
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
        isPremium: topicPremium,
        subTopics: [
          {
            id: "st_rpsc",
            topicId: "top_chauhan",
            chapterId: "ch_raj",
            number: 1,
            title: "RPSC PYQ",
            hindiTitle: "RPSC PYQ",
            questions: [
              { id: "q1", text: "Q1", options: ["A", "B", "C", "D"], correctIndex: 0, explanation: "", topicId: "top_chauhan", subtopicId: "st_rpsc" },
            ],
          },
          {
            id: "st_rssb",
            topicId: "top_chauhan",
            chapterId: "ch_raj",
            number: 2,
            title: "RSSB PYQ",
            hindiTitle: "RSSB PYQ",
            questions: [
              { id: "q2", text: "Q2", options: ["A", "B", "C", "D"], correctIndex: 1, explanation: "", topicId: "top_chauhan", subtopicId: "st_rssb" },
            ],
          },
        ],
        questions: [
          { id: "q1", text: "Q1", options: ["A", "B", "C", "D"], correctIndex: 0, explanation: "", topicId: "top_chauhan", subtopicId: "st_rpsc" },
          { id: "q2", text: "Q2", options: ["A", "B", "C", "D"], correctIndex: 1, explanation: "", topicId: "top_chauhan", subtopicId: "st_rssb" },
          ...(withUnassigned ? [{ id: "q3", text: "Q3", options: ["A", "B", "C", "D"], correctIndex: 2, explanation: "", topicId: "top_chauhan" }] : []),
        ],
      },
      {
        id: "top_legacy",
        chapterId: "ch_raj",
        subjectId: "sub_hist",
        number: 2,
        title: "Legacy Topic",
        hindiTitle: "पुराना टॉपिक",
        subTopics: [],
        questions: [{ id: "q4", text: "Q4", options: ["A", "B", "C", "D"], correctIndex: 0, explanation: "", topicId: "top_legacy" }],
      },
    ],
  },
];

function findByText(container: HTMLElement, matcher: string | RegExp): HTMLElement | null {
  const els = Array.from(container.querySelectorAll<HTMLElement>("h1,h2,h3,h4,p,span,div,button"));
  for (const el of els) {
    // Prefer leaf-ish elements whose text matches directly
    const txt = (el.textContent || "").trim();
    if (typeof matcher === "string" ? txt === matcher : matcher.test(txt)) {
      const hasMatchingChild = Array.from(el.children).some((c) => {
        const cTxt = (c.textContent || "").trim();
        return typeof matcher === "string" ? cTxt === matcher : matcher.test(cTxt);
      });
      if (!hasMatchingChild) return el;
    }
  }
  return null;
}

describe("TopicsTab Sub-Topic Navigation", () => {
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

  it("hides unassigned card when all topic questions belong to subtopics and never renders All Topic MCQs", async () => {
    await act(async () => {
      root.render(
        <TopicsTab
          progressStore={{}}
          subjects={subjects}
          chapters={makeChapters(false)}
          selectedSubjectId="sub_hist"
          onSelectSubject={vi.fn()}
          selectedChapterId="ch_raj"
          onSelectChapter={vi.fn()}
          selectedTopicId="top_chauhan"
          onSelectTopic={vi.fn()}
          onStartSession={vi.fn()}
        />
      );
    });
    expect(findByText(container, "RPSC PYQ")).toBeTruthy();
    expect(findByText(container, "RSSB PYQ")).toBeTruthy();
    expect(container.textContent).not.toMatch(/All Topic MCQs/i);
    expect(container.textContent).not.toMatch(/General \/ Unassigned MCQs/i);
  });

  it("shows General / Unassigned MCQs card only when unassigned questions exist alongside subtopics", async () => {
    await act(async () => {
      root.render(
        <TopicsTab
          progressStore={{}}
          subjects={subjects}
          chapters={makeChapters(true)}
          selectedSubjectId="sub_hist"
          onSelectSubject={vi.fn()}
          selectedChapterId="ch_raj"
          onSelectChapter={vi.fn()}
          selectedTopicId="top_chauhan"
          onSelectTopic={vi.fn()}
          onStartSession={vi.fn()}
        />
      );
    });
    expect(findByText(container, /General \/ Unassigned MCQs/i)).toBeTruthy();
  });

  it("navigates back from subtopic detail to subtopics list", async () => {
    await act(async () => {
      root.render(
        <TopicsTab
          progressStore={{}}
          subjects={subjects}
          chapters={makeChapters(false)}
          selectedSubjectId="sub_hist"
          onSelectSubject={vi.fn()}
          selectedChapterId="ch_raj"
          onSelectChapter={vi.fn()}
          selectedTopicId="top_chauhan"
          onSelectTopic={vi.fn()}
          onStartSession={vi.fn()}
        />
      );
    });
    const rpscEl = findByText(container, "RPSC PYQ");
    expect(rpscEl).toBeTruthy();
    await act(async () => {
      rpscEl!.click();
    });
    const backBtn = container.querySelector<HTMLButtonElement>('[aria-label="Go Back"]');
    expect(backBtn).toBeTruthy();
    await act(async () => {
      backBtn!.click();
    });
    expect(findByText(container, "RSSB PYQ")).toBeTruthy();
  });

  it("locks child subtopics and unassigned bucket when parent topic is premium", async () => {
    const onOpenPremium = vi.fn();
    await act(async () => {
      root.render(
        <TopicsTab
          progressStore={{}}
          subjects={subjects}
          chapters={makeChapters(true, true)}
          selectedSubjectId="sub_hist"
          onSelectSubject={vi.fn()}
          selectedChapterId="ch_raj"
          onSelectChapter={vi.fn()}
          selectedTopicId="top_chauhan"
          onSelectTopic={vi.fn()}
          onStartSession={vi.fn()}
          onOpenPremium={onOpenPremium}
        />
      );
    });
    const rpscEl = findByText(container, "RPSC PYQ");
    expect(rpscEl).toBeTruthy();
    await act(async () => {
      rpscEl!.click();
    });
    expect(onOpenPremium).toHaveBeenCalledTimes(1);

    const unassignedEl = findByText(container, /General \/ Unassigned MCQs/i);
    expect(unassignedEl).toBeTruthy();
    await act(async () => {
      unassignedEl!.click();
    });
    expect(onOpenPremium).toHaveBeenCalledTimes(2);
  });

  it("opens TopicDetailView directly for legacy topics with 0 subtopics and shows subtopic counts in TopicListItem", async () => {
    await act(async () => {
      root.render(
        <TopicsTab
          progressStore={{}}
          subjects={subjects}
          chapters={makeChapters(false)}
          selectedSubjectId="sub_hist"
          onSelectSubject={vi.fn()}
          selectedChapterId="ch_raj"
          onSelectChapter={vi.fn()}
          selectedTopicId={null}
          onSelectTopic={vi.fn()}
          onStartSession={vi.fn()}
        />
      );
    });
    // AnimatedCount is mocked to reduced-motion below (instant final
    // values) because jsdom does not run requestAnimationFrame without
    // pretendToBeVisual — previously this assertion raced the 600ms
    // count-up and caught intermediate/garbled values.
    expect(container.textContent).toContain("2 Sub-Topics · 2 Questions");
    expect(container.textContent).toContain("1 Question");

    await act(async () => {
      root.render(
        <TopicsTab
          progressStore={{}}
          subjects={subjects}
          chapters={makeChapters(false)}
          selectedSubjectId="sub_hist"
          onSelectSubject={vi.fn()}
          selectedChapterId="ch_raj"
          onSelectChapter={vi.fn()}
          selectedTopicId="top_legacy"
          onSelectTopic={vi.fn()}
          onStartSession={vi.fn()}
        />
      );
    });
    expect(container.querySelector("#topic-detail-view")).toBeTruthy();
    expect(container.querySelector("#subtopics-explorer")).toBeNull();
  });

  it("starts filtered practice sessions for a chosen subtopic and for General / Unassigned MCQs", async () => {
    const onStartSession = vi.fn();
    await act(async () => {
      root.render(
        <TopicsTab
          progressStore={{}}
          subjects={subjects}
          chapters={makeChapters(true)}
          selectedSubjectId="sub_hist"
          onSelectSubject={vi.fn()}
          selectedChapterId="ch_raj"
          onSelectChapter={vi.fn()}
          selectedTopicId="top_chauhan"
          onSelectTopic={vi.fn()}
          onStartSession={onStartSession}
        />
      );
    });

    await act(async () => {
      findByText(container, "RPSC PYQ")!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="topic-practice-mode-btn"]')!.click();
    });
    expect(onStartSession).toHaveBeenCalledTimes(1);
    expect(onStartSession.mock.calls[0][0].subtopicId).toBe("st_rpsc");
    expect(onStartSession.mock.calls[0][0].questionIds).toEqual(["q1"]);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label="Go Back"]')!.click();
    });
    await act(async () => {
      findByText(container, /General \/ Unassigned MCQs/i)!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="topic-practice-mode-btn"]')!.click();
    });
    expect(onStartSession).toHaveBeenCalledTimes(2);
    expect(onStartSession.mock.calls[1][0].subtopicId).toBeUndefined();
    expect(onStartSession.mock.calls[1][0].questionIds).toEqual(["q3"]);
  });

  it("TopicInteractionModal renders Sub-Topics picker, cascades topic premium, and passes subtopicId", async () => {
    const onStartPractice = vi.fn();
    const onOpenPremium = vi.fn();
    const chapter = makeChapters(false)[0];
    const topic = chapter.topics[0];

    await act(async () => {
      root.render(
        <TopicInteractionModal
          isOpen={true}
          topic={topic}
          activeChapter={chapter}
          onClose={vi.fn()}
          onStartPractice={onStartPractice}
          onOpenPremium={onOpenPremium}
        />
      );
    });
    expect(findByText(container, "RPSC PYQ")).toBeTruthy();
    expect(findByText(container, "RSSB PYQ")).toBeTruthy();
    expect(container.textContent).not.toMatch(/General \/ Unassigned MCQs/i);
    expect(container.textContent).not.toMatch(/All Topic MCQs/i);

    await act(async () => {
      findByText(container, "RSSB PYQ")!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="modal-practice-mode-btn"]')!.click();
    });
    expect(onStartPractice).toHaveBeenCalledWith(false, "st_rssb");

    const premiumTopic = makeChapters(true, true)[0].topics[0];
    await act(async () => {
      root.render(
        <TopicInteractionModal
          isOpen={true}
          topic={premiumTopic}
          activeChapter={chapter}
          onClose={vi.fn()}
          onStartPractice={onStartPractice}
          onOpenPremium={onOpenPremium}
        />
      );
    });
    await act(async () => {
      findByText(container, "RPSC PYQ")!.click();
    });
    expect(onOpenPremium).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("3 MCQs");
  });

  it("TopicInteractionModal preserves selected subtopic across prop refresh", async () => {
    const onStartPractice = vi.fn();
    const chapter = makeChapters(false)[0];
    const topic = { ...chapter.topics[0] };

    await act(async () => {
      root.render(
        <TopicInteractionModal
          isOpen={true}
          topic={topic}
          activeChapter={chapter}
          onClose={vi.fn()}
          onStartPractice={onStartPractice}
        />
      );
    });
    await act(async () => {
      findByText(container, "RSSB PYQ")!.click();
    });

    // Re-render with fresh topic/subTopics object references
    const refreshedTopic = {
      ...topic,
      subTopics: topic.subTopics!.map((st) => ({ ...st })),
    };
    await act(async () => {
      root.render(
        <TopicInteractionModal
          isOpen={true}
          topic={refreshedTopic}
          activeChapter={chapter}
          onClose={vi.fn()}
          onStartPractice={onStartPractice}
        />
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="modal-practice-mode-btn"]')!.click();
    });
    expect(onStartPractice).toHaveBeenCalledWith(false, "st_rssb");
  });

  it("enforces parent and child premium locks on direct deep-linked TopicDetailView entry", async () => {
    const onStartSession = vi.fn();
    const onOpenPremium = vi.fn();

    await act(async () => {
      root.render(
        <TopicsTab
          progressStore={{}}
          subjects={subjects}
          chapters={makeChapters(false, true)}
          selectedSubjectId="sub_hist"
          onSelectSubject={vi.fn()}
          selectedChapterId="ch_raj"
          onSelectChapter={vi.fn()}
          selectedTopicId="top_chauhan"
          onSelectTopic={vi.fn()}
          selectedSubTopicId="st_rpsc"
          onSelectSubTopic={vi.fn()}
          onStartSession={onStartSession}
          onOpenPremium={onOpenPremium}
        />
      );
    });

    const practiceBtn = container.querySelector<HTMLButtonElement>('[data-testid="topic-practice-mode-btn"]');
    expect(practiceBtn).toBeTruthy();
    await act(async () => {
      practiceBtn!.click();
    });
    expect(onOpenPremium).toHaveBeenCalledTimes(1);
    expect(onStartSession).not.toHaveBeenCalled();

    // Child subTopic.isPremium lock even when parent topic is free
    const childPremiumChapters = makeChapters(false, false);
    childPremiumChapters[0].topics[0].subTopics![0].isPremium = true;
    await act(async () => {
      root.render(
        <TopicsTab
          progressStore={{}}
          subjects={subjects}
          chapters={childPremiumChapters}
          selectedSubjectId="sub_hist"
          onSelectSubject={vi.fn()}
          selectedChapterId="ch_raj"
          onSelectChapter={vi.fn()}
          selectedTopicId="top_chauhan"
          onSelectTopic={vi.fn()}
          selectedSubTopicId="st_rpsc"
          onSelectSubTopic={vi.fn()}
          onStartSession={onStartSession}
          onOpenPremium={onOpenPremium}
        />
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="topic-test-mode-btn"]')!.click();
    });
    expect(onOpenPremium).toHaveBeenCalledTimes(2);
    expect(onStartSession).not.toHaveBeenCalled();
  });

  it("ChapterDetailView filters handleStartTopic by subtopicId and unassigned bucket and blocks locked items", async () => {
    const onStartSession = vi.fn();
    const chapter = makeChapters(true, false)[0];
    const chaptersMap = { [chapter.id]: chapter };

    await act(async () => {
      root.render(
        <QuestionsProvider>
          <ProgressProvider>
            <ChapterDetailView
              chapterId={chapter.id}
              chaptersMap={chaptersMap}
              onBack={vi.fn()}
              onStartSession={onStartSession}
              onAddTopic={vi.fn()}
              onEditTopic={vi.fn()}
              onRemoveTopic={vi.fn()}
              onAddQuestions={vi.fn()}
            />
          </ProgressProvider>
        </QuestionsProvider>
      );
    });

    // Open Chauhan modal -> pick RSSB PYQ -> start practice
    await act(async () => {
      findByText(container, "Chauhan")!.click();
    });
    await act(async () => {
      findByText(container, "RSSB PYQ")!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="modal-practice-mode-btn"]')!.click();
    });

    expect(onStartSession).toHaveBeenCalledTimes(1);
    expect(onStartSession.mock.calls[0][0].subtopicId).toBe("st_rssb");
    expect(onStartSession.mock.calls[0][0].questionIds).toEqual(["q2"]);

    // Re-open Chauhan modal -> pick General / Unassigned MCQs -> start practice
    await act(async () => {
      findByText(container, "Chauhan")!.click();
    });
    await act(async () => {
      findByText(container, /General \/ Unassigned MCQs/i)!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="modal-practice-mode-btn"]')!.click();
    });

    expect(onStartSession).toHaveBeenCalledTimes(2);
    expect(onStartSession.mock.calls[1][0].subtopicId).toBeUndefined();
    expect(onStartSession.mock.calls[1][0].questionIds).toEqual(["q3"]);

    // Locked parent topic in ChapterDetailView triggers disha_open_premium_modal and does not start session
    const premiumListener = vi.fn();
    window.addEventListener("disha_open_premium_modal", premiumListener);
    try {
      const lockedChapter = makeChapters(true, true)[0];
      await act(async () => {
        root.render(
          <QuestionsProvider>
            <ProgressProvider>
              <ChapterDetailView
                chapterId={lockedChapter.id}
                chaptersMap={{ [lockedChapter.id]: lockedChapter }}
                onBack={vi.fn()}
                onStartSession={onStartSession}
                onAddTopic={vi.fn()}
                onEditTopic={vi.fn()}
                onRemoveTopic={vi.fn()}
                onAddQuestions={vi.fn()}
              />
            </ProgressProvider>
          </QuestionsProvider>
        );
      });

      await act(async () => {
        findByText(container, "Chauhan")!.click();
      });
      await act(async () => {
        findByText(container, "RPSC PYQ")!.click();
      });
      await act(async () => {
        container.querySelector<HTMLButtonElement>('[data-testid="modal-practice-mode-btn"]')!.click();
      });

      expect(premiumListener).toHaveBeenCalled();
      expect(onStartSession).toHaveBeenCalledTimes(2);
    } finally {
      window.removeEventListener("disha_open_premium_modal", premiumListener);
    }
  });
});
