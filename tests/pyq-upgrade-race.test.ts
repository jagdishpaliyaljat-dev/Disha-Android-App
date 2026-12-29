// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import type { PYQPaper } from "../src/types";

const STORAGE_KEY = "remix_rajprep_pyq_papers_v2";

function makePaper(id: string, withQuestions: boolean): PYQPaper {
  return {
    id,
    title: `Paper ${id}`,
    hindiTitle: `पेपर ${id}`,
    examBoard: "RPSC",
    paperYear: "2024",
    category: "RAS",
    description: "",
    durationMinutes: 180,
    totalMarks: 200,
    marksPerQuestion: 2,
    negativeMarking: 0.33,
    questionCount: withQuestions ? 1 : 0,
    questions: withQuestions
      ? [
          {
            id: `${id}-q1`,
            text: "Sample Q",
            options: ["A", "B", "C", "D"],
            correctOptionIndex: 0,
          } as any,
        ]
      : [],
    officialKeyReleased: true,
    isPublished: true,
    createdAt: "2024-01-01T00:00:00.000Z",
  };
}

function deferred<T = void>() {
  let resolve!: (v: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flushAsync = () => new Promise((r) => setTimeout(r, 20));

describe("PYQ upgrade-path IDB-first persistence (pyqStorage.ts)", () => {
  const mockSaveIdb = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    localStorage.clear();
    vi.doMock("../src/utils/localDatabaseEngine", () => ({
      saveLocalPYQPapers: mockSaveIdb,
    }));
  });

  it("does NOT strip localStorage questions[] until IndexedDB write resolves", async () => {
    const d = deferred<void>();
    mockSaveIdb.mockReturnValueOnce(d.promise);

    const legacyPaper = makePaper("p1", true);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([legacyPaper]));

    const { saveLocalPYQPapers } = await import("../src/utils/pyqStorage");
    saveLocalPYQPapers([legacyPaper]);

    // Immediately after call (before IDB resolves), localStorage MUST still hold questions[]
    const midFlight = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    expect(midFlight).toHaveLength(1);
    expect(midFlight[0].questions).toHaveLength(1);

    await flushAsync();
    expect(mockSaveIdb).toHaveBeenCalledTimes(1);
    expect(mockSaveIdb).toHaveBeenCalledWith([legacyPaper]);

    // Still unstripped while deferred promise is pending
    const stillPending = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    expect(stillPending[0].questions).toHaveLength(1);

    // Once IDB commits, localStorage is compacted to metadata-only
    d.resolve();
    await flushAsync();
    const afterCommit = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    expect(afterCommit).toHaveLength(1);
    expect(afterCommit[0].questions).toEqual([]);
    expect(afterCommit[0].questionCount).toBe(1);
  });

  it("keeps legacy localStorage questions[] intact if IndexedDB write rejects", async () => {
    const d = deferred<void>();
    mockSaveIdb.mockReturnValueOnce(d.promise);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const legacyPaper = makePaper("p2", true);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([legacyPaper]));

    const { saveLocalPYQPapers } = await import("../src/utils/pyqStorage");
    saveLocalPYQPapers([legacyPaper]);

    d.reject(new Error("IDB quota exceeded"));
    await flushAsync();

    const afterFailure = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    expect(afterFailure).toHaveLength(1);
    expect(afterFailure[0].questions).toHaveLength(1);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("rescues unmigrated legacy localStorage questions when called with metadata-only rows", async () => {
    const d = deferred<void>();
    mockSaveIdb.mockReturnValueOnce(d.promise);

    const legacyPaper = makePaper("p3", true);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([legacyPaper]));

    const metadataOnlyUpdate = {
      ...makePaper("p3", false),
      title: "Paper p3 updated title",
      questionCount: 1,
    };

    const { saveLocalPYQPapers } = await import("../src/utils/pyqStorage");
    saveLocalPYQPapers([metadataOnlyUpdate]);

    await flushAsync();
    expect(mockSaveIdb).toHaveBeenCalledTimes(1);
    expect(mockSaveIdb.mock.calls[0][0][0].questions).toHaveLength(1);

    // Still intact before resolve
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]")[0].questions).toHaveLength(1);

    d.resolve();
    await flushAsync();
    const afterCommit = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    expect(afterCommit[0].title).toBe("Paper p3 updated title");
    expect(afterCommit[0].questions).toEqual([]);
    expect(afterCommit[0].questionCount).toBe(1);
  });

  it("ignores stale IDB completions when a newer save supersedes them", async () => {
    const d1 = deferred<void>();
    const d2 = deferred<void>();
    mockSaveIdb.mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);

    const p1 = makePaper("p4", true);
    const p2 = makePaper("p5", true);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([p1]));

    const { saveLocalPYQPapers } = await import("../src/utils/pyqStorage");
    saveLocalPYQPapers([p1]);
    saveLocalPYQPapers([p1, p2]);

    d1.resolve();
    await flushAsync();
    // Stale gen=1 must NOT strip localStorage while gen=2 is still pending
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]")[0].questions).toHaveLength(1);

    d2.resolve();
    await flushAsync();
    const afterCommit = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    expect(afterCommit).toHaveLength(2);
    expect(afterCommit.every((p: PYQPaper) => p.questions.length === 0)).toBe(true);
  });
});
