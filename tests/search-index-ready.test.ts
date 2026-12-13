// Regression (E2E audit P1-13): UltraFastSearchEngine.buildIndex() used to
// mark itself ready even when every IndexedDB cursor failed — search then
// stayed permanently empty for the session because GlobalSearchModal only
// rebuilds when isReady() is false. A failed/partial build must leave
// isReady() === false so the next open retries, while whatever partial
// records were indexed remain searchable in the meantime.
import { describe, it, expect, vi, beforeAll } from "vitest";

const state = vi.hoisted(() => ({
  mode: "success" as "success" | "allError" | "oneError" | "nullDb",
}));

const mkQuestion = (id: string, text: string) => ({
  id, text, options: ["A", "B", "C", "D"], correctIndex: 0, explanation: "why",
});

vi.mock("../src/utils/localDatabaseEngine", () => {
  const STORES = { MCQS: "mcqs", TOPICS: "topics", PYQS: "pyqs" };
  const makeRequest = (storeName: string, value: any) => {
    const fail = state.mode === "allError" || (state.mode === "oneError" && storeName === STORES.TOPICS);
    const req: any = {};
    queueMicrotask(() => {
      if (fail) {
        req.onerror?.({ target: { error: new Error("cursor failed") } });
        return;
      }
      req.onsuccess?.({
        target: {
          result: {
            value,
            continue: () => queueMicrotask(() => req.onsuccess?.({ target: { result: null } })),
          },
        },
      });
    });
    return req;
  };
  const values: Record<string, any> = {
    mcqs: mkQuestion("db_q1", "IndexedDB rivers question"),
    topics: { id: "db_t1", title: "Geography\" Topics", hindiTitle: "", chapterId: "c1", subjectId: "s1", number: 1 },
    pyqs: { id: "db_p1", title: "RAS 2023 Paper", examBoard: "RPSC", paperYear: 2023, questions: [] },
  };
  return {
    STORES,
    openLocalDatabase: async () => {
      if (state.mode === "nullDb") return null;
      return {
        transaction: (storeName: string) => ({
          objectStore: () => ({ openCursor: () => makeRequest(storeName, values[storeName]) }),
        }),
      };
    },
  };
});

vi.mock("../src/utils/questionsStorage", () => ({
  loadUserQuestionsStore: () => ({
    customQuestions: [mkQuestion("local_q1", "Localstorage mountains question")],
    cloudCacheQuestions: [],
  }),
}));

describe("UltraFastSearchEngine readiness (P1-13 regression)", () => {
  let engine: any;

  beforeAll(async () => {
    const mod = await import("../src/utils/ultraFastSearchEngine");
    engine = mod.fastSearchEngine;
  });

  it("marks ready after a complete successful build", async () => {
    state.mode = "success";
    await engine.buildIndex();
    expect(engine.isReady()).toBe(true);
    expect(engine.getItemCount()).toBeGreaterThanOrEqual(3);
  });

  it("does NOT mark ready when IndexedDB is unavailable, but partial local results still searchable", async () => {
    state.mode = "nullDb";
    await engine.buildIndex();
    expect(engine.isReady()).toBe(false);
    const { results } = engine.search("mountains");
    expect(results.some((r: any) => r.id === "q_local_q1")).toBe(true);
  });

  it("does NOT mark ready when a store cursor errors", async () => {
    state.mode = "oneError";
    await engine.buildIndex();
    expect(engine.isReady()).toBe(false);
  });

  it("recovers: a later successful build marks ready again (retry works)", async () => {
    state.mode = "success";
    await engine.buildIndex();
    expect(engine.isReady()).toBe(true);
  });
});
