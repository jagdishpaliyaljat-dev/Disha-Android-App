// @vitest-environment jsdom
// Regression (E2E audit P1-14): PDFExportModal initialised selectedPYQId /
// selectedTestId from the EMPTY initial arrays, so PYQ/mock exports started
// blank after async load. Selections must auto-sync to the first item when
// papers/tests arrive.
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { PDFExportModal } from "../src/components/PDFExportModal";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const sampleQ = { id: "q1", text: "Q1?", options: ["A", "B", "C", "D"], correctIndex: 0, explanation: "" };

vi.mock("../src/utils/pyqStorage", () => ({
  loadLocalPYQPapers: () => [],
  fetchPYQPapers: async () => [
    { id: "pyq_first", title: "RAS Pre 2023", paperYear: 2023, questions: [sampleQ] },
    { id: "pyq_second", title: "RAS Pre 2024", paperYear: 2024, questions: [sampleQ] },
  ],
  INITIAL_PYQ_PAPERS: [],
}));

vi.mock("../src/utils/liveTestStorage", () => ({
  loadLocalLiveTests: () => [],
  fetchLiveTests: async () => [
    { id: "live_first", title: "RAS Full Mock 1", questions: [sampleQ] },
    { id: "live_second", title: "RAS Full Mock 2", questions: [sampleQ] },
  ],
  INITIAL_LIVE_TESTS: [],
}));

vi.mock("../src/utils/pdfConfigService", () => ({
  usePdfConfig: () => ({
    config: {
      allowedFormats: { question_paper: true, question_paper_omr: false, answer_key: false, detailed_solutions: false },
      maxQuestionsFree: 0,
      defaultColorMode: "color",
    },
    isLoading: false,
    refresh: vi.fn(),
  }),
  getTodayPDFDownloadCount: () => 0,
  incrementTodayPDFDownloadCount: vi.fn(),
}));

vi.mock("../src/services/payment/featureAccessService", () => ({
  canAccess: () => ({ allowed: true }),
  isUserActivePremium: () => true,
  trackFeatureUsage: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../src/utils/userProfileStorage", () => ({
  loadUserProfile: () => ({ id: "u1", email: "a@b.c", role: "student" }),
  isUserAdmin: () => false,
}));

describe("PDFExportModal async selection sync (P1-14 regression)", () => {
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

  const renderModal = async () => {
    await act(async () => {
      root.render(
        <PDFExportModal
          subjects={[]}
          chapters={[]}
          progressStore={{}}
          onClose={vi.fn()}
        />
      );
    });
    // Flush the async loadData() fetches + sync effects.
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  };

  const clickSource = async (label: string) => {
    const btn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === label
    );
    expect(btn, `source button ${label}`).toBeTruthy();
    await act(async () => { btn!.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  };

  it("auto-selects the first fetched PYQ paper", async () => {
    await renderModal();
    await clickSource("PYQ");
    const select = container.querySelector<HTMLSelectElement>("select");
    const pyqSelect = Array.from(container.querySelectorAll("select")).find((s) =>
      Array.from(s.options).some((o) => o.value === "pyq_first")
    );
    expect(pyqSelect, "PYQ select rendered").toBeTruthy();
    expect(pyqSelect!.value).toBe("pyq_first");
    expect(select).toBeTruthy();
  });

  it("auto-selects the first fetched live test for mock export", async () => {
    await renderModal();
    await clickSource("Mock Test");
    const mockSelect = Array.from(container.querySelectorAll("select")).find((s) =>
      Array.from(s.options).some((o) => o.value === "live_first")
    );
    expect(mockSelect, "mock select rendered").toBeTruthy();
    expect(mockSelect!.value).toBe("live_first");
  });
});
