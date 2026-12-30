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

vi.mock("../src/components/ShareModal", () => ({
  __esModule: true,
  default: ({ isOpen, data }: { isOpen: boolean; data: { title: string } }) =>
    isOpen ? <div data-testid="mock-share-modal">{data.title}</div> : null,
}));

const sampleQuestions: Question[] = [
  {
    id: "q_ar_1",
    text: "Which river is the longest river in Western Rajasthan?",
    options: ["Mahi", "Banas", "Chambal", "Luni"],
    correctIndex: 3,
    explanation: "Luni is the longest river in Western Rajasthan.",
    importantFact: "Luni is also known as Sagarmati at its origin.",
    chapterId: "ch_geo_1",
    topicId: "top_rivers_1",
  },
  {
    id: "q_ar_2",
    text: "Where does the Luni river originate?",
    options: ["Nag Pahar", "Bairath Hills", "Kumbhalgarh", "Gogunda"],
    correctIndex: 0,
    explanation: "Luni originates from Nag Pahar in Ajmer.",
    chapterId: "ch_geo_1",
    topicId: "top_rivers_1",
  },
  {
    id: "q_ar_3",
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

const guestProfile: UserProfile = {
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

describe("Analysis Report & Performance Summary UI Verification", () => {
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
    if (typeof Element !== "undefined") {
      if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {};
      if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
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

  it("renders redesigned Disha PYQ Analysis Report with working filters, review errors, share, and English-only UI", async () => {
    const onClose = vi.fn();
    const onStartNewSession = vi.fn();
    const onOpenLogin = vi.fn();

    await act(async () => {
      root.render(
        <ProgressProvider>
          <QuestionsProvider>
            <MCQSessionModal
              session={practiceSession}
              settings={baseSettings}
              userProfile={guestProfile}
              questionsMap={questionsMap}
              onUpdateProgress={vi.fn()}
              onToggleBookmark={vi.fn()}
              onClose={onClose}
              onStartNewSession={onStartNewSession}
              onOpenLogin={onOpenLogin}
            />
          </QuestionsProvider>
        </ProgressProvider>
      );
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
    });

    // Q1: Answer correctly ("Luni")
    const q1CorrectBtn = Array.from(container.querySelectorAll("#mcq-content-scroll button")).find(
      (b) => b.textContent?.includes("Luni")
    ) as HTMLButtonElement;
    expect(q1CorrectBtn).toBeTruthy();
    await act(async () => {
      q1CorrectBtn.click();
    });

    // Advance to Q2
    const nextBtn = findButtonByText(container, "Next");
    expect(nextBtn).toBeTruthy();
    await act(async () => {
      nextBtn!.click();
    });

    // Q2: Answer wrongly ("Bairath Hills", correct is "Nag Pahar")
    const q2WrongBtn = Array.from(container.querySelectorAll("#mcq-content-scroll button")).find(
      (b) => b.textContent?.includes("Bairath Hills")
    ) as HTMLButtonElement;
    expect(q2WrongBtn).toBeTruthy();
    await act(async () => {
      q2WrongBtn.click();
    });

    // Leave Q3 skipped and submit Practice
    const submitBtn = container.querySelector('button[aria-label="Submit Practice"]') as HTMLButtonElement;
    expect(submitBtn).toBeTruthy();
    await act(async () => {
      submitBtn.click();
    });

    const confirmSubmitBtn = findButtonByText(container, "Yes, Submit Now");
    expect(confirmSubmitBtn).toBeTruthy();
    await act(async () => {
      confirmSubmitBtn!.click();
    });

    const summary = container.querySelector("#session-summary-screen") as HTMLElement;
    expect(summary).toBeTruthy();

    const summaryText = summary.textContent || "";
    // 1. Header & minimal hero (2026-12-14 result redesign: shared TestResultView)
    expect(summaryText).toContain("Analysis Report");
    expect(summaryText).toContain("Performance Summary");
    expect(summaryText).toContain("Rivers of Rajasthan");
    expect(summaryText).toContain("Solutions");
    expect(summaryText).not.toContain("Performance Breakdown");
    expect(summaryText).not.toContain("Target Benchmark (75%)");
    expect(summaryText).not.toContain("Question Grid");
    expect(summaryText).not.toContain("Solution Audit");
    expect(summaryText).not.toContain("Session Leaderboard");
    expect(summary.querySelector('[data-testid="mock-leaderboard"]')).toBeNull();

    // Correct rows start collapsed; Wrong/Skipped start expanded.
    // Q2 (wrong) explanation is visible without any tap:
    expect(summaryText).toContain("Explanation");
    expect(summaryText).not.toContain("Mastery Keys");
    const q1Row = summary.querySelector("#result-q-q_ar_1") as HTMLElement;
    expect(q1Row).toBeTruthy();
    expect(q1Row.textContent || "").not.toContain("Key Takeaway");
    const q1Toggle = q1Row.querySelector("button") as HTMLButtonElement;
    expect(q1Toggle).toBeTruthy();
    await act(async () => {
      q1Toggle.click();
    });
    expect(q1Row.textContent || "").toContain("Key Takeaway");

    // 2. English-only UI & zero legacy burgundy/gold hexes
    expect(summaryText).toContain("Guest Mode: Sign in to save your score and sync mistakes.");
    expect(summaryText).toContain("Sign In");
    expect(summaryText).not.toContain("अतिथि मोड");
    expect(summaryText).not.toContain("लॉगिन करें");
    expect(summaryText).not.toContain("इन अ रो");
    const html = summary.innerHTML;
    expect(html).not.toContain("#520014");
    expect(html).not.toContain("#E5B869");
    expect(html).not.toContain("#1C1518");
    expect(html).not.toContain("#FAF5ED");

    // 3. Guest Sign In CTA works
    const signInBtn = findButtonByText(summary, "Sign In");
    expect(signInBtn).toBeTruthy();
    await act(async () => {
      signInBtn!.click();
    });
    expect(onOpenLogin).toHaveBeenCalledTimes(1);

    // 4. Filter chips in Solutions filter rows accurately
    expect(summary.querySelector("#result-q-q_ar_1")).toBeTruthy();
    expect(summary.querySelector("#result-q-q_ar_2")).toBeTruthy();
    expect(summary.querySelector("#result-q-q_ar_3")).toBeTruthy();

    const wrongTab = findButtonByText(summary, "Wrong");
    expect(wrongTab).toBeTruthy();
    await act(async () => {
      wrongTab!.click();
    });
    expect(summary.querySelector("#result-q-q_ar_1")).toBeNull();
    expect(summary.querySelector("#result-q-q_ar_2")).toBeTruthy();
    expect(summary.querySelector("#result-q-q_ar_3")).toBeNull();

    const skippedTab = findButtonByText(summary, "Skipped");
    expect(skippedTab).toBeTruthy();
    await act(async () => {
      skippedTab!.click();
    });
    expect(summary.querySelector("#result-q-q_ar_1")).toBeNull();
    expect(summary.querySelector("#result-q-q_ar_2")).toBeNull();
    expect(summary.querySelector("#result-q-q_ar_3")).toBeTruthy();

    // 5. Review Wrong button starts mistake-review session with wrong question IDs
    const reviewErrorsBtn = findButtonByText(summary, "Review Wrong (1)");
    expect(reviewErrorsBtn).toBeTruthy();
    await act(async () => {
      reviewErrorsBtn!.click();
    });
    expect(onStartNewSession).toHaveBeenCalledWith(
      expect.objectContaining({
        questionIds: ["q_ar_2"],
        source: "all-wrong",
      })
    );

    // 6. Header share icon opens ShareModal
    const shareBtn = summary.querySelector('button[aria-label="Share result"]') as HTMLButtonElement;
    expect(shareBtn).toBeTruthy();
    await act(async () => {
      shareBtn!.click();
    });
    expect(container.querySelector('[data-testid="mock-share-modal"]')).toBeTruthy();

    // 7. Home (sticky footer) calls onClose
    const dashboardBtn = Array.from(summary.querySelectorAll("button")).find(
      (b) => (b.textContent || "").trim() === "Home"
    ) as HTMLButtonElement | undefined;
    expect(dashboardBtn).toBeTruthy();
    await act(async () => {
      dashboardBtn!.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  }, 15000);
});
