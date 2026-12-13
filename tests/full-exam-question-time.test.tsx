// @vitest-environment jsdom
// Regression (E2E audit P1-9): FullExamModal recorded a fabricated 25s for
// every question because timeSpentSeconds was never accumulated (the
// per-question start timestamp was reset on navigation but the elapsed
// delta was discarded). Real viewed durations must be recorded instead.
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { FullExamModal } from "../src/components/FullExamModal";
import type { Question } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const recorded: any[] = [];
const state = vi.hoisted(() => ({ now: 1_000_000 }));

vi.mock("canvas-confetti", () => ({ default: vi.fn() }));

vi.mock("../src/utils/performanceStorage", () => ({
  recordQuestionAttempt: (rec: any) => { recorded.push(rec); },
}));

vi.mock("../src/utils/studentWriteBuffer", () => ({
  flushStudentWriteBuffer: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../src/services/payment/featureAccessService", () => ({
  canAccess: () => ({ allowed: true, message: "" }),
  trackFeatureUsage: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../src/utils/userProfileStorage", () => ({
  isProfileAuthenticated: () => true,
}));

const mkQ = (id: string): Question => ({
  id,
  text: `Question ${id}?`,
  options: ["Alpha", "Beta", "Gamma", "Delta"],
  correctIndex: 0,
  explanation: "",
  chapterId: "ch1",
  topicId: "t1",
  subjectId: "s1",
} as Question);

const questions = [mkQ("fq1"), mkQ("fq2"), mkQ("fq3")];
const chapters = [{
  id: "ch1", subjectId: "s1", number: 1, title: "Chapter One", hindiTitle: "Ch1",
  topics: [{
    id: "t1", chapterId: "ch1", subjectId: "s1", number: 1, title: "Topic One", hindiTitle: "T1",
    questions,
  }],
}] as any;

describe("FullExamModal per-question time (P1-9 regression)", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;
  let dateSpy: any;

  const clickById = async (id: string) => {
    const el = container.querySelector<HTMLElement>(`#${id}`);
    expect(el, `#${id}`).toBeTruthy();
    await act(async () => { el!.click(); });
  };

  const clickButtonWithText = async (text: string) => {
    const btn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes(text)
    );
    expect(btn, `button "${text}"`).toBeTruthy();
    await act(async () => { btn!.click(); });
  };

  const answerCurrentWithAlpha = async () => {
    const btn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Alpha")
    );
    expect(btn, "option Alpha").toBeTruthy();
    await act(async () => { btn!.click(); });
  };

  beforeEach(() => {
    // jsdom does not implement scroll APIs used by the exam screen.
    (Element.prototype as any).scrollIntoView = vi.fn();
    (window as any).scrollTo = vi.fn();
    recorded.length = 0;
    state.now = 1_000_000;
    dateSpy = vi.spyOn(Date, "now").mockImplementation(() => state.now);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    dateSpy?.mockRestore();
  });

  it("records real viewed durations per question instead of a fabricated 25s", async () => {
    await act(async () => {
      root.render(
        <FullExamModal
          isOpen={true}
          onClose={vi.fn()}
          allQuestions={questions}
          chapters={chapters}
          subjects={[{ id: "s1", name: "Subject One" } as any]}
          progressStore={{}}
          settings={{ soundEffects: false, hapticFeedback: false } as any}
          userProfile={{ id: "u1", email: "a@b.c", role: "student" } as any}
          onUpdateProgress={vi.fn()}
          onToggleBookmark={vi.fn()}
        />
      );
    });

    await clickById("btn-start-full-exam");

    // Q (position 0): view 12s, answer, next.
    await answerCurrentWithAlpha();
    state.now += 12_000;
    await clickButtonWithText("Next Question");

    // Position 1: view 7s, answer, next.
    await answerCurrentWithAlpha();
    state.now += 7_000;
    await clickButtonWithText("Next Question");

    // Position 2 (last): view 3s, answer, submit via confirm dialog.
    await answerCurrentWithAlpha();
    state.now += 3_000;
    await clickButtonWithText("Submit Exam");
    await clickById("btn-confirm-final-submit");

    expect(recorded).toHaveLength(3);
    const times = recorded.map((r) => r.timeTakenSeconds).sort((a, b) => a - b);
    // 12s and 7s banked on navigation; last question 3s -> Math.max(5, 3) = 5.
    // (Buggy code recorded 25 for every question.)
    expect(times).toEqual([5, 7, 12]);
  });
});
