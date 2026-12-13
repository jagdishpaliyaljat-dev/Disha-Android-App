// @vitest-environment jsdom
// Regression (E2E audit P1-15): ExamPaperAnalyzerModal silently dropped
// pages whose extraction request failed or returned no questions. A partial
// extraction must now show a visible warning naming the failed/empty pages,
// while still proceeding to review with the pages that did scan.
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ExamPaperAnalyzerModal } from "../src/components/analyzer/ExamPaperAnalyzerModal";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const state = vi.hoisted(() => ({ mode: "partial" as "partial" | "allFail" }));

const draftQ = (txt: string) => ({
  originalQuestionNumber: 1,
  text: txt,
  options: ["A", "B", "C", "D"],
  correctIndex: 0,
  explanation: "",
});

vi.mock("../src/utils/api", () => ({
  apiFetch: async (_url: string, opts: any) => {
    const body = JSON.parse(opts.body);
    const page = body.files?.[0]?.pageNumber;
    if (state.mode === "allFail") {
      return { ok: false, status: 500, json: async () => ({ error: "server boom" }) };
    }
    if (page === 2) return { ok: false, status: 500, json: async () => ({ error: "server boom" }) };
    if (page === 3) return { ok: true, json: async () => ({ questions: [] }) };
    return { ok: true, json: async () => ({ questions: [draftQ("Page one question?")] }) };
  },
}));

vi.mock("../src/components/analyzer/PaperUploadSection", () => ({
  PaperUploadSection: ({ onStartAnalysis }: any) => (
    <button
      data-testid="stub-start-analysis"
      onClick={() =>
        onStartAnalysis(
          [1, 2, 3].map((n) => ({
            id: `f${n}`, name: `page${n}.png`, mimeType: "image/png",
            pageNumber: n, base64Data: "x",
          })),
          "",
          { examName: "RAS Pre" } as any
        )
      }
    >
      STUB_START
    </button>
  ),
}));

vi.mock("../src/components/analyzer/ExtractionReviewSection", () => ({
  ExtractionReviewSection: () => <div>REVIEW_STEP_RENDERED</div>,
}));
vi.mock("../src/components/analyzer/AnalysisReportView", () => ({
  AnalysisReportView: () => <div>REPORT_STEP</div>,
}));
vi.mock("../src/components/analyzer/QuestionComparisonModal", () => ({
  QuestionComparisonModal: () => null,
}));
vi.mock("../src/components/analyzer/AnalysesHistoryModal", () => ({
  AnalysesHistoryModal: () => null,
}));

vi.mock("../src/utils/examPaperStorage", () => ({
  getAnalysesHistory: async () => [],
  saveExamAnalysis: vi.fn(),
  deleteLocalAnalysis: vi.fn(),
  clearAllLocalAnalyses: vi.fn(),
  updateQuestionMatchReview: vi.fn(),
}));

vi.mock("../src/utils/examOcrExtractor", () => ({
  extractQuestionsFromImage: async () => [],
  extractQuestionsFromText: async () => [],
}));

vi.mock("../src/utils/examMatcher", () => ({
  matchQuestionAgainstBank: vi.fn(),
  calculateCoverageMetrics: vi.fn(),
}));

vi.mock("../src/utils/aiUsageTracker", () => ({
  recordAIUsage: vi.fn(),
}));

describe("ExamPaperAnalyzerModal partial extraction (P1-15 regression)", () => {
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

  const renderAndStart = async () => {
    await act(async () => {
      root.render(
        <ExamPaperAnalyzerModal
          isOpen={true}
          subjects={[]}
          chapters={[]}
          questions={[]}
          onStartSession={vi.fn()}
          onNavigateToChapter={vi.fn()}
        />
      );
    });
    const btn = container.querySelector<HTMLButtonElement>('[data-testid="stub-start-analysis"]');
    expect(btn, "stub start button").toBeTruthy();
    await act(async () => { btn!.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  };

  it("warns about failed and empty pages while still proceeding to review", async () => {
    state.mode = "partial";
    await renderAndStart();
    const text = container.textContent || "";
    expect(text).toContain("REVIEW_STEP_RENDERED");
    expect(text).toContain("Partial extraction");
    expect(text).toContain("failed to scan (page 2)");
    expect(text).toContain("no readable questions were detected on page(s) 3");
  });

  it("error message names the failed pages when every page fails", async () => {
    state.mode = "allFail";
    await renderAndStart();
    const text = container.textContent || "";
    expect(text).not.toContain("REVIEW_STEP_RENDERED");
    expect(text).toContain("failed to scan entirely");
  });
});
