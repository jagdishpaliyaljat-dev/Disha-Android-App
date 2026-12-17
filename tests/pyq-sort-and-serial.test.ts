import { describe, it, expect } from "vitest";
import { sortPYQPapers, formatCleanPYQTitle } from "../src/utils/pyqSort";
import { resolvePaperFolderKey, sortPYQFolders } from "../src/utils/pyqFolderStorage";
import type { PYQFolder, PYQPaper } from "../src/types";

const makePaper = (id: string, title: string, overrides: Partial<PYQPaper> = {}): PYQPaper => ({
  id,
  title,
  hindiTitle: title,
  examBoard: "RSMSSB",
  paperYear: "2026",
  category: "CET 12th Level",
  description: "",
  durationMinutes: 150,
  totalMarks: 240,
  marksPerQuestion: 2,
  negativeMarking: 0.33,
  questionCount: 120,
  questions: [],
  isPublished: true,
  createdAt: "2026-12-16T00:00:00Z",
  ...overrides,
});

describe("pyqSort", () => {
  it("sorts CET papers chronologically by date and shift when sortOrder is unset", () => {
    const unsorted = [
      makePaper("1", "CET 12 LEVEL [ 3 DEC 2ND SHIFT]"),
      makePaper("2", "CET 12 LEVEL [1DEC 2ND SHIFT]"),
      makePaper("3", "CET 12 LEVEL [ 02 DEC 1ST SHIFT ]"),
      makePaper("4", "CET 12 LEVEL [ 3 DEC 1ST SHIFT ]"),
      makePaper("5", "CET 12 LEVEL [01 DEC 1ST SHIFT ]"),
      makePaper("6", "CET 12 LEVEL [ 2 DEC 2ND SHIFT]"),
    ];

    const sorted = sortPYQPapers(unsorted);
    expect(sorted.map((p) => p.id)).toEqual(["5", "2", "3", "6", "4", "1"]);
  });

  it("prioritizes explicit positive sortOrder over date/title order", () => {
    const papers = [
      makePaper("a", "CET 12 LEVEL [01 DEC 1ST SHIFT ]", { sortOrder: 3 }),
      makePaper("b", "CET 12 LEVEL [ 3 DEC 2ND SHIFT]", { sortOrder: 1 }),
      makePaper("c", "CET 12 LEVEL [ 02 DEC 1ST SHIFT ]"),
      makePaper("d", "CET 12 LEVEL [ 2 DEC 2ND SHIFT]", { sortOrder: 2 }),
    ];

    const sorted = sortPYQPapers(papers);
    expect(sorted.map((p) => p.id)).toEqual(["b", "d", "a", "c"]);
  });

  it("cleans messy bracket and date spacing in titles", () => {
    expect(formatCleanPYQTitle("CET 12 LEVEL [ 02 DEC 1ST SHIFT ]")).toBe("CET 12 LEVEL [02 DEC 1ST SHIFT]");
    expect(formatCleanPYQTitle("CET 12 LEVEL [1DEC 2ND SHIFT]")).toBe("CET 12 LEVEL [1 DEC 2ND SHIFT]");
  });

  it("resolves folder keys by explicit folderId, category match, or fallback", () => {
    const folders: PYQFolder[] = [
      { id: "f-ras", name: "RAS Pre", sortOrder: 2, createdAt: "2026-12-17T00:00:00Z" },
      { id: "f-cet", name: "CET 12th Level", sortOrder: 1, createdAt: "2026-12-17T00:00:00Z" },
    ];
    expect(sortPYQFolders(folders).map((f) => f.id)).toEqual(["f-cet", "f-ras"]);
    expect(resolvePaperFolderKey(makePaper("p1", "Test", { folderId: "f-ras" }), folders)).toBe("f-ras");
    expect(resolvePaperFolderKey(makePaper("p2", "Test", { category: "cet 12th level" }), folders)).toBe("f-cet");
    expect(resolvePaperFolderKey(makePaper("p3", "Test", { category: "Patwar" }), folders)).toBe("cat:patwar");
    expect(resolvePaperFolderKey(makePaper("p4", "Test", { category: "" }), folders)).toBe("unassigned");
  });
});
