// @vitest-environment jsdom
// Regression (E2E audit P0-2): ChapterDetailView must not crash with a
// hooks-order error when the chapter resolves AFTER the first render
// (async curriculum load). All hooks must run before the !chapter return.
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ChapterDetailView } from "../src/components/ChapterDetailView";
import { QuestionsProvider } from "../src/context/QuestionsContext";
import { ProgressProvider } from "../src/context/ProgressContext";
import type { Chapter } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../src/services/payment/premiumConfigService", () => ({
  isVipProgramEnabled: () => true,
}));
vi.mock("../src/services/payment/featureAccessService", () => ({
  canAccess: () => ({ allowed: true }),
  consumeFeatureQuota: vi.fn().mockResolvedValue(undefined),
  trackFeatureUsage: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../src/utils/userProfileStorage", () => ({
  loadUserProfile: () => ({ uid: "u1", isPremium: false, role: "student" }),
  isUserAdmin: () => false,
  isProfileAuthenticated: () => true,
}));

const chapter: Chapter = {
  id: "ch_hooks",
  subjectId: "sub_hist",
  number: 1,
  title: "Hooks Chapter",
  hindiTitle: "हुक चैप्टर",
  topics: [
    {
      id: "top_hooks",
      chapterId: "ch_hooks",
      subjectId: "sub_hist",
      number: 1,
      title: "Hooks Topic",
      hindiTitle: "हुक टॉपिक",
      questions: [
        { id: "q1", text: "Q1", options: ["A", "B", "C", "D"], correctIndex: 0, explanation: "", topicId: "top_hooks" },
      ],
    },
  ],
} as Chapter;

const renderView = (chaptersMap: Record<string, Chapter>) => (
  <QuestionsProvider>
    <ProgressProvider>
      <ChapterDetailView
        chapterId="ch_hooks"
        chaptersMap={chaptersMap}
        onBack={vi.fn()}
        onStartSession={vi.fn()}
        onAddTopic={vi.fn()}
        onEditTopic={vi.fn()}
        onRemoveTopic={vi.fn()}
        onAddQuestions={vi.fn()}
      />
    </ProgressProvider>
  </QuestionsProvider>
);

describe("ChapterDetailView hooks order (P0-2 regression)", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("renders not-found first, then the chapter when it resolves later — without hooks crash", async () => {
    await act(async () => {
      root.render(renderView({}));
    });
    expect(container.textContent).toContain("Chapter not found");

    // Async curriculum arrives: same mounted component now gets the chapter.
    // Before the fix this threw "Rendered more hooks than during the previous render".
    await act(async () => {
      root.render(renderView({ [chapter.id]: chapter }));
    });
    expect(container.textContent).not.toContain("Chapter not found");
    expect(container.textContent).toContain("Hooks Topic");
  });
});
