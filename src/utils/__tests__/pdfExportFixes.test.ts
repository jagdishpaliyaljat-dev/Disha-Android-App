// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Chapter, Subject } from "../../types";

const mocks = vi.hoisted(() => ({
  isNativePlatform: vi.fn(() => false),
  savePdf: vi.fn(),
  printHtml: vi.fn(),
  html2canvas: vi.fn(),
  jsPdfOutput: vi.fn(),
  jsPdfSave: vi.fn(),
  jsPdfAddImage: vi.fn(),
  jsPdfAddPage: vi.fn(),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: mocks.isNativePlatform,
  },
  registerPlugin: (name: string) => {
    if (name === "DishaPdf") return { savePdf: mocks.savePdf };
    if (name === "DishaPrint") return { printHtml: mocks.printHtml, print: vi.fn() };
    return {};
  },
}));

vi.mock("html2canvas", () => ({
  default: mocks.html2canvas,
}));

vi.mock("jspdf", () => ({
  jsPDF: class MockjsPDF {
    addImage = mocks.jsPdfAddImage;
    addPage = mocks.jsPdfAddPage;
    output = mocks.jsPdfOutput;
    save = mocks.jsPdfSave;
  },
}));

import {
  filterQuestionsForExport,
  generateAndDownloadPDF,
  printHTMLViaNativeOrBrowser,
} from "../pdfGenerator";

describe("PDF Export Root-Cause Fixes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isNativePlatform.mockReturnValue(false);
    mocks.html2canvas.mockImplementation(async () => ({
      width: 1588,
      height: 2246,
      toDataURL: () => "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    }));
    mocks.jsPdfOutput.mockImplementation((type: string) => {
      if (type === "datauristring") return "data:application/pdf;filename=generated.pdf;base64,JVBERi0xLjQK";
      if (type === "blob") return new Blob(["%PDF-1.4\n"], { type: "application/pdf" });
      return "";
    });
    mocks.savePdf.mockResolvedValue({
      saved: true,
      filename: "Disha_PYQ_test.pdf",
      location: "Downloads/DishaPYQ/Disha_PYQ_test.pdf",
      opened: true,
    });
    mocks.printHtml.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("matches subjectId across case, hyphens, underscores, and subject.slug", () => {
    const subjects: Subject[] = [
      { id: "raj_history", slug: "rajasthan-history", name: "Rajasthan History" } as Subject,
    ];
    const chapters: Chapter[] = [
      {
        id: "ch1",
        subjectId: "Rajasthan-History",
        number: 1,
        title: "Ancient",
        topics: [
          {
            id: "t1",
            number: 1,
            title: "Civilizations",
            questions: [
              { id: "q1", text: "Q1?", options: ["A", "B", "C", "D"], correctIndex: 0, explanation: "" },
            ],
          } as any,
        ],
      } as Chapter,
    ];

    const res = filterQuestionsForExport(subjects, chapters, {}, {
      contentType: "subject",
      subjectId: "raj_history",
      chapterId: "all",
      topicId: "all",
      filterType: "all",
      format: "question_paper",
      layout: "compact",
      fontSize: "normal",
      includeCoverPage: false,
      showPageNumbers: true,
      showHeaderFooter: true,
      includeTestInstructions: false,
      includeSubjectTopicNames: false,
      includeBlankAnswerSheet: false,
    });

    expect(res.count).toBe(1);
    expect(res.subjectTitle).toBe("Rajasthan History");
  });

  it("handles chapters/topics with missing arrays and null progressStore without throwing", () => {
    const chapters = [
      { id: "ch_empty", subjectId: "s1", number: 1, title: "Empty" },
      { id: "ch_bad_topic", subjectId: "s1", number: 2, title: "Bad", topics: [{ id: "t_empty", title: "No Qs" }] },
    ] as unknown as Chapter[];

    const res = filterQuestionsForExport([], chapters, undefined as any, {
      contentType: "subject",
      subjectId: "all",
      chapterId: "all",
      topicId: "all",
      filterType: "all",
      format: "question_paper",
      layout: "compact",
      fontSize: "normal",
      includeCoverPage: false,
      showPageNumbers: true,
      showHeaderFooter: true,
      includeTestInstructions: false,
      includeSubjectTopicNames: false,
      includeBlankAnswerSheet: false,
    });

    expect(res.count).toBe(0);
    expect(res.questions).toEqual([]);
  });

  it("uses native DishaPdf.savePdf on Android Capacitor instead of silent blob download", async () => {
    mocks.isNativePlatform.mockReturnValue(true);
    const messages: string[] = [];

    const ok = await generateAndDownloadPDF(
      `<!DOCTYPE html><html><body><section class="a4-page">Hi</section></body></html>`,
      "Disha_PYQ_test",
      (p) => messages.push(p.message)
    );

    expect(ok).toBe(true);
    expect(mocks.jsPdfSave).not.toHaveBeenCalled();
    expect(mocks.savePdf).toHaveBeenCalledWith({
      base64: "JVBERi0xLjQK",
      filename: "Disha_PYQ_test.pdf",
      openAfterSave: true,
    });
    expect(messages.some((m) => m.includes("Downloads/DishaPYQ/Disha_PYQ_test.pdf"))).toBe(true);
  });

  it("returns false instead of fake success when native DishaPdf.savePdf rejects", async () => {
    mocks.isNativePlatform.mockReturnValue(true);
    mocks.savePdf.mockRejectedValueOnce(new Error("MediaStore insert failed"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const ok = await generateAndDownloadPDF(
      `<!DOCTYPE html><html><body><section class="a4-page">Hi</section></body></html>`,
      "Disha_PYQ_fail.pdf"
    );

    expect(ok).toBe(false);
    expect(consoleSpy).toHaveBeenCalled();
  });

  it("releases canvas backing store and completes even if fonts.ready never resolves", async () => {
    let capturedCanvas: { width: number; height: number; toDataURL: () => string } | null = null;
    mocks.html2canvas.mockImplementation(async () => {
      capturedCanvas = {
        width: 1588,
        height: 2246,
        toDataURL: () => "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
      };
      return capturedCanvas;
    });

    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: string, options?: any) => {
      const el = originalCreateElement(tag, options);
      if (tag.toLowerCase() === "iframe") {
        Object.defineProperty(el, "contentDocument", {
          configurable: true,
          get() {
            const mockDoc = document.implementation.createHTMLDocument("pdf");
            Object.defineProperty(mockDoc, "fonts", {
              value: { ready: new Promise(() => {}) }, // never resolves
            });
            return mockDoc;
          },
        });
      }
      return el;
    });

    const createObjectUrlSpy = vi.fn(() => "blob:mock-pdf");
    const revokeSpy = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectUrlSpy });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeSpy });

    const ok = await generateAndDownloadPDF(
      `<!DOCTYPE html><html><body><section class="a4-page">Page 1</section></body></html>`,
      "Disha_PYQ_offline.pdf"
    );

    expect(ok).toBe(true);
    expect(capturedCanvas).not.toBeNull();
    expect(capturedCanvas!.width).toBe(0);
    expect(capturedCanvas!.height).toBe(0);
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
  }, 5000);

  it("routes printHTMLViaNativeOrBrowser to DishaPrint.printHtml on Android Capacitor", async () => {
    mocks.isNativePlatform.mockReturnValue(true);

    const ok = await printHTMLViaNativeOrBrowser("<html><body>Paper</body></html>", "RAS_Paper");

    expect(ok).toBe(true);
    expect(mocks.printHtml).toHaveBeenCalledWith({
      html: "<html><body>Paper</body></html>",
      jobName: "RAS_Paper",
    });
  });
});
