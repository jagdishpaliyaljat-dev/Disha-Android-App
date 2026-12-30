// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { MCQSessionModal } from "../src/components/MCQSessionModal";
import { ProgressProvider } from "../src/context/ProgressContext";
import { QuestionsProvider } from "../src/context/QuestionsContext";
import type { AppSettings, MCQSession, Question, UserProfile } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("canvas-confetti", () => ({
  default: Object.assign(vi.fn(), { reset: vi.fn() }),
}));

vi.mock("../src/utils/audioFeedback", () => ({
  playCorrectSound: vi.fn(),
  playWrongSound: vi.fn(),
  playClickSound: vi.fn(),
  triggerHaptic: vi.fn(),
}));

vi.mock("../src/utils/hindiSpeechReader", () => ({
  speakHindiQuestion: vi.fn(),
  stopHindiSpeech: vi.fn(),
}));

vi.mock("../src/utils/admobService", () => ({
  loadAdMobConfig: vi.fn(() => ({ frequencyControl: { resultInterstitialDelayMs: 0 } })),
  recordQuizCompletionAndMaybeShowAd: vi.fn(async () => {}),
}));

vi.mock("../src/utils/studentWriteBuffer", () => ({
  flushStudentWriteBuffer: vi.fn(async () => {}),
  setAdminPreviewSession: vi.fn(),
}));

vi.mock("../src/utils/performanceStorage", () => ({
  recordQuestionAttempt: vi.fn(),
  loadPerformanceStore: vi.fn(() => ({})),
  saveSmartTestRecord: vi.fn(),
}));

vi.mock("../src/services/payment/featureAccessService", () => ({
  canAccess: vi.fn(() => ({ allowed: true })),
  isAdFreeEntitled: vi.fn(() => false),
}));

const sampleQuestions: Question[] = [
  {
    id: "q_prac_1",
    text: "Which river is the longest river in Western Rajasthan?",
    options: ["Mahi", "Banas", "Chambal", "Luni"],
    correctIndex: 3,
    explanation: "Luni is the longest river in Western Rajasthan.",
    chapterId: "ch_geo_1",
    topicId: "top_rivers_1",
  },
  {
    id: "q_prac_2",
    text: "Where does the Luni river originate?",
    options: ["Nag Pahar", "Bairath Hills", "Kumbhalgarh", "Gogunda"],
    correctIndex: 0,
    explanation: "Luni originates from Nag Pahar in Ajmer.",
    chapterId: "ch_geo_1",
    topicId: "top_rivers_1",
  },
  {
    id: "q_prac_3",
    text: "Which lake is the largest saltwater lake in Rajasthan?",
    options: ["Pichola", "Sambhar", "Fateh Sagar", "Nakki"],
    correctIndex: 1,
    explanation: "Sambhar Lake is India's largest inland salt lake.",
    chapterId: "ch_geo_1",
    topicId: "top_rivers_1",
  },
];

const questionsMap: Record<string, Question> = Object.fromEntries(
  sampleQuestions.map((q) => [q.id, q])
);

const practiceSession: MCQSession = {
  title: "Rivers of Rajasthan",
  subtitle: "Topic Practice",
  questionIds: sampleQuestions.map((q) => q.id),
  extraQuestions: sampleQuestions,
  source: "topic",
  topicId: "top_rivers_1",
  chapterId: "ch_geo_1",
  isTestMode: false,
  shuffleQuestions: false,
};

const baseSettings: AppSettings = {
  darkMode: false,
  eyeComfort: false,
  textSize: "M",
  shuffleQuestions: false,
  shuffleOptions: false,
  soundEffects: false,
  hapticFeedback: false,
} as AppSettings;

const studentProfile: UserProfile = {
  id: "guest_test_1",
  name: "Test Student",
  role: "student",
  isPremium: false,
} as UserProfile;

function findButtonByText(container: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll("button")).find((btn) =>
    btn.textContent?.toLowerCase().includes(text.toLowerCase())
  ) as HTMLButtonElement | undefined;
}

describe("Practice MCQ Submit Button & Back-Before-Submit Protection", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    if (typeof globalThis.IntersectionObserver === "undefined") {
      (globalThis as any).IntersectionObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() { return []; }
      };
    }
    if (typeof Element !== "undefined" && !Element.prototype.scrollTo) {
      Element.prototype.scrollTo = () => {};
    }
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
    window.history.replaceState({}, "", "/topics/geo/ch_geo_1?session=1");
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  const renderPracticeSession = async (onClose = vi.fn()) => {
    await act(async () => {
      root.render(
        <ProgressProvider>
          <QuestionsProvider>
            <MCQSessionModal
              session={practiceSession}
              settings={baseSettings}
              userProfile={studentProfile}
              questionsMap={questionsMap}
              onUpdateProgress={vi.fn()}
              onToggleBookmark={vi.fn()}
              onClose={onClose}
              onStartNewSession={vi.fn()}
            />
          </QuestionsProvider>
        </ProgressProvider>
      );
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
    });
    return onClose;
  };

  it("renders a Submit button in Practice Mode header and opens confirmation modal on click", async () => {
    const onClose = await renderPracticeSession();

    const submitBtn = container.querySelector('button[aria-label="Submit Practice"]') as HTMLButtonElement;
    expect(submitBtn).toBeTruthy();
    expect(submitBtn.textContent).toContain("Submit");

    await act(async () => {
      submitBtn.click();
    });

    expect(container.textContent).toContain("Submit Practice?");
    expect(container.textContent).toContain("You have answered 0 out of 3 questions.");
    expect(onClose).not.toHaveBeenCalled();

    // Clicking Continue Practice dismisses modal without closing session
    const continueBtn = findButtonByText(container, "Continue Practice");
    expect(continueBtn).toBeTruthy();
    await act(async () => {
      continueBtn!.click();
    });
    expect(container.textContent).not.toContain("Yes, Submit Now");
    expect(onClose).not.toHaveBeenCalled();
  }, 15000);

  it("requires Submit when clicking Header Back or Hardware Back mid-practice (partial attempt), then closes cleanly after Submit", async () => {
    const onClose = await renderPracticeSession();

    // Answer Q1 (partial attempt: 1 out of 3 questions)
    const optionButtons = Array.from(container.querySelectorAll("#mcq-content-scroll button")).filter(
      (b) => b.textContent?.includes("Luni")
    ) as HTMLButtonElement[];
    expect(optionButtons.length).toBeGreaterThan(0);
    await act(async () => {
      optionButtons[0].click();
    });

    // 1. Clicking Header Back button must NOT exit directly
    const headerBackBtn = container.querySelector('button[aria-label="Submit & Exit Practice"]') as HTMLButtonElement;
    expect(headerBackBtn).toBeTruthy();
    await act(async () => {
      headerBackBtn.click();
    });

    expect(onClose).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Submit Practice?");
    expect(container.textContent).toContain("You have answered 1 of 3 questions.");
    expect(container.textContent).toContain("Submit & View Result");
    expect(container.textContent).toContain("Continue Practice");
    expect(container.textContent).not.toContain("Discard & Close");

    // 2. Pressing Android Hardware Back while confirm dialog is open dismisses dialog back to practice (never exits unsubmitted)
    await act(async () => {
      window.dispatchEvent(new CustomEvent("disha:sessionHardwareBack"));
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain("Submit & View Result");

    // 3. Pressing Android Hardware Back again opens the Submit-before-exit dialog
    await act(async () => {
      window.dispatchEvent(new CustomEvent("disha:sessionHardwareBack"));
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Submit & View Result");

    // 4. Clicking "Submit & View Result" opens Analysis Report (#session-summary-screen)
    const submitAndViewBtn = findButtonByText(container, "Submit & View Result");
    expect(submitAndViewBtn).toBeTruthy();
    await act(async () => {
      submitAndViewBtn!.click();
    });

    const summaryScreen = container.querySelector("#session-summary-screen");
    expect(summaryScreen).toBeTruthy();
    expect(container.textContent).toContain("Analysis Report");
    expect(onClose).not.toHaveBeenCalled();

    // 5. Once submitted, clicking Back / Return to Dashboard or Hardware Back closes cleanly
    const exitReportBtn = container.querySelector('button[aria-label="Exit results"]') as HTMLButtonElement;
    expect(exitReportBtn).toBeTruthy();
    await act(async () => {
      exitReportBtn.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    await act(async () => {
      window.dispatchEvent(new CustomEvent("disha:sessionHardwareBack"));
    });
    expect(onClose).toHaveBeenCalledTimes(2);
  }, 15000);

  it("closes cleanly on popstate after Practice submission and guards popstate before submission", async () => {
    const onClose = await renderPracticeSession();

    // Active Practice: popstate opens Submit dialog instead of closing
    await act(async () => {
      window.dispatchEvent(new PopStateEvent("popstate", { state: { hasSession: true } }));
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Submit & View Result");

    // Submit via header Submit flow -> Yes, Submit Now
    const continueBtn = findButtonByText(container, "Continue Practice");
    await act(async () => {
      continueBtn!.click();
    });
    const submitBtn = container.querySelector('button[aria-label="Submit Practice"]') as HTMLButtonElement;
    await act(async () => {
      submitBtn.click();
    });
    const yesSubmitBtn = findButtonByText(container, "Yes, Submit Now");
    expect(yesSubmitBtn).toBeTruthy();
    await act(async () => {
      yesSubmitBtn!.click();
    });

    expect(container.querySelector("#session-summary-screen")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();

    // Popstate after submission closes cleanly
    await act(async () => {
      window.dispatchEvent(new PopStateEvent("popstate", { state: { hasSession: true } }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  }, 15000);

  it("reveals Mastery Keys in place without scrolling the question away on submit", async () => {
    const scrollIntoViewSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewSpy;

    await renderPracticeSession();

    const screenRoot = container.querySelector("#mcq-screen-container") as HTMLElement;
    const scrollEl = container.querySelector("#mcq-content-scroll") as HTMLElement;
    expect(screenRoot.className).not.toContain("transition-colors");
    expect(scrollEl.className).not.toContain("[overflow-scrolling:touch]");

    // Simulate viewport bounds on scroll container so explanation bottom triggers bounded scrollTop adjustment
    Object.defineProperty(scrollEl, "clientHeight", { value: 440, configurable: true });
    Object.defineProperty(scrollEl, "scrollHeight", { value: 1200, configurable: true });
    vi.spyOn(scrollEl, "getBoundingClientRect").mockReturnValue({
      top: 60,
      bottom: 500,
      left: 0,
      right: 360,
      width: 360,
      height: 440,
      x: 0,
      y: 60,
      toJSON: () => {},
    } as DOMRect);

    const origGetRect = Element.prototype.getBoundingClientRect;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this !== scrollEl && this.textContent?.includes("Mastery Keys")) {
        return {
          top: 420,
          bottom: 580,
          left: 0,
          right: 360,
          width: 360,
          height: 160,
          x: 0,
          y: 420,
          toJSON: () => {},
        } as DOMRect;
      }
      return origGetRect.call(this);
    });

    const optionButtons = Array.from(container.querySelectorAll("#mcq-content-scroll button")).filter(
      (b) => b.textContent?.includes("Luni")
    ) as HTMLButtonElement[];
    await act(async () => {
      optionButtons[0].click();
      await new Promise((resolve) => setTimeout(resolve, 200));
    });

    expect(container.textContent).toContain("Mastery Keys");
    expect(container.textContent).toContain("Next Question");
    expect(scrollIntoViewSpy).not.toHaveBeenCalled();
    // Regression guard (2026-12-12): submitting must never move the scroll
    // position — the question stays in place and the explanation renders
    // below it for manual reading. scrollTop must remain untouched (0).
    expect(scrollEl.scrollTop).toBe(0);
  }, 15000);
});
