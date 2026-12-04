// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { AIImportModal } from "../src/components/AIImportModal";
import type { Chapter, Subject, UserQuestionsStore } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const mockSavePYQPaper = vi.fn(async () => true);
const mockCommitQuestions = vi.fn(async () => ({
  success: true,
  committedCount: 2,
  failedCount: 0,
  failedQuestionIds: [],
  cloudSynced: true,
  message: "ok",
}));

vi.mock("../src/utils/pyqStorage", () => ({
  loadLocalPYQPapers: () => [],
  fetchPYQPapers: async () => [],
  savePYQPaper: (...args: any[]) => mockSavePYQPaper(...args),
}));

vi.mock("../src/utils/liveTestStorage", () => ({
  loadLocalLiveTests: () => [],
  fetchLiveTests: async () => [],
  saveLiveTest: vi.fn(async () => true),
}));

vi.mock("../src/lib/mcqImport/commit", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    commitQuestions: (...args: any[]) => mockCommitQuestions(...args),
  };
});

vi.mock("../src/lib/supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        order: () => Promise.resolve({ data: [], error: null }),
      }),
    }),
  },
  isSupabaseConfigured: () => false,
}));

const mockSubjects: Subject[] = [
  { id: "sub_hist", name: "Rajasthan History", hindiName: "राजस्थान इतिहास", icon: "book", color: "purple" } as any,
];

const mockChapters: Chapter[] = [
  {
    id: "chap_mewar",
    subjectId: "sub_hist",
    title: "Mewar",
    hindiTitle: "मेवाड़",
    topics: [{ id: "top_haldi", title: "Haldighati", hindiTitle: "हल्दीघाटी" }],
  } as any,
];

const mockStore: UserQuestionsStore = {
  customQuestions: [],
  editedQuestions: {},
  deletedQuestionIds: [],
  customSubjects: [],
  customChapters: [],
  customTopics: [],
  cloudCacheQuestions: [],
};

const waitForText = async (container: HTMLElement, text: string, timeoutMs: number = 2500) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (container.textContent?.includes(text)) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
  }
};

const setNativeInputValue = (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
};

describe("AIImportModal E2E — PYQ Paper Only Destination", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    mockSavePYQPaper.mockClear();
    mockCommitQuestions.mockClear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  it("imports a full CET exam paper into PYQ Vault ONLY without dumping into Subject/Topic bank", async () => {
    const onImportQuestions = vi.fn();
    const onClose = vi.fn();

    await act(async () => {
      root.render(
        <AIImportModal
          isOpen={true}
          onClose={onClose}
          questionsStore={mockStore}
          subjects={mockSubjects}
          chapters={mockChapters}
          onImportQuestions={onImportQuestions}
        />
      );
    });
    await waitForText(container, "Target Syllabus");

    // 1. Default mode shows Target Syllabus
    expect(container.textContent).toContain("Target Syllabus");

    // 2. Click "PYQ Paper Only" destination button
    const pyqOnlyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("PYQ Paper Only")
    );
    expect(pyqOnlyBtn).toBeTruthy();

    await act(async () => {
      pyqOnlyBtn!.click();
    });

    // Target Syllabus is hidden; Target PYQ Exam Paper is visible
    expect(container.textContent).not.toContain("Target Syllabus");
    expect(container.textContent).toContain("Target PYQ Exam Paper");

    // 3. Enter Paper Title
    const titleInput = container.querySelector('input[placeholder*="CET 12th Level"]') as HTMLInputElement;
    expect(titleInput).toBeTruthy();
    await act(async () => {
      setNativeInputValue(titleInput, "CET 12th Level (1 Dec Exam Paper)");
    });

    // 4. Switch to "2. Paste JSON"
    const pasteJsonBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("2. Paste JSON")
    );
    expect(pasteJsonBtn).toBeTruthy();
    await act(async () => {
      pasteJsonBtn!.click();
    });

    // 5. Paste 2 mixed questions (Maths + GK)
    const samplePaperJson = JSON.stringify([
      {
        question: "If x + 5 = 12, find x.",
        options: ["5", "6", "7", "8"],
        answer: "C",
        explanation: "12 - 5 = 7",
      },
      {
        question: "Which city is known as the Pink City of India?",
        options: ["Jodhpur", "Jaipur", "Udaipur", "Kota"],
        answer: "B",
        explanation: "Jaipur is known as the Pink City.",
      },
    ]);

    const jsonTextarea = container.querySelector("textarea") as HTMLTextAreaElement;
    expect(jsonTextarea).toBeTruthy();
    await act(async () => {
      setNativeInputValue(jsonTextarea, samplePaperJson);
    });

    // 6. Click "Preview & Analyze Questions"
    const previewBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Preview & Analyze Questions")
    );
    expect(previewBtn).toBeTruthy();
    await act(async () => {
      previewBtn!.click();
    });
    await waitForText(container, "2 of 2 Questions Selected");

    expect(container.textContent).toContain("2 of 2 Questions Selected");

    // 7. Click "Save 2 Questions to Database"
    const saveBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Save 2 Questions to Database")
    );
    expect(saveBtn).toBeTruthy();
    await act(async () => {
      saveBtn!.click();
    });
    await waitForText(container, "Import Successful!");

    // 8. Verify PYQ paper saved ONLY to PYQ Vault and NOT to Subject/Topic Bank
    expect(mockSavePYQPaper).toHaveBeenCalledTimes(1);
    const savedPaper = mockSavePYQPaper.mock.calls[0][0];
    expect(savedPaper.title).toBe("CET 12th Level (1 Dec Exam Paper)");
    expect(savedPaper.isPublished).toBe(true);
    expect(savedPaper.questionCount).toBe(2);
    expect(savedPaper.questions).toHaveLength(2);
    for (const q of savedPaper.questions) {
      expect(q.subjectId).toBe("");
      expect(q.chapterId).toBe("");
      expect(q.topicId).toBe("");
      expect(q.isPYQ).toBe(true);
      expect(q.questionClassification).toBe("pyq");
      expect(q.id.startsWith("pyq-q-")).toBe(true);
    }

    expect(mockCommitQuestions).not.toHaveBeenCalled();
    expect(onImportQuestions).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Import Successful!");
    expect(container.textContent).toContain("Saved 2 questions directly to PYQ Paper only");
  });
});
