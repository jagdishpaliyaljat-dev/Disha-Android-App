import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { getSubTopicDisplayName, getSubTopicSecondaryTitle } from "../src/utils/curriculumUtils";
import {
  LOCAL_DB_VERSION,
  STORES,
  idbClear,
  saveLocalSubTopics,
  getLocalSubTopics,
  saveLocalMCQs,
  getLocalMCQsBySubTopic,
} from "../src/utils/localDatabaseEngine";
import type { SubTopic, Topic, Question, MCQSession, UserQuestionsStore } from "../src/types";

function createStringList(items: () => string[]) {
  return {
    contains: (name: string) => items().includes(name),
    [Symbol.iterator]: () => items()[Symbol.iterator](),
  };
}

function createFakeIndexedDB(options?: { initialVersion?: number; precreateMcqsWithoutSubtopicIndex?: boolean }) {
  const stores = new Map<
    string,
    {
      keyPath: string;
      records: Map<any, any>;
      indexes: Map<string, { keyPath: string; unique: boolean }>;
    }
  >();

  let currentVersion = options?.initialVersion ?? 0;

  if (options?.precreateMcqsWithoutSubtopicIndex) {
    const mcqIndexes = new Map<string, { keyPath: string; unique: boolean }>([
      ["by_topicId", { keyPath: "topicId", unique: false }],
      ["by_chapterId", { keyPath: "chapterId", unique: false }],
      ["by_subjectId", { keyPath: "subjectId", unique: false }],
      ["by_paperId", { keyPath: "paperId", unique: false }],
      ["by_updatedAt", { keyPath: "updatedAt", unique: false }],
    ]);
    stores.set("mcqs", {
      keyPath: "id",
      records: new Map(),
      indexes: mcqIndexes,
    });
  }

  const makeStoreHandle = (storeName: string, txState?: { finishOp: () => void; startOp: () => void }) => {
    const def = stores.get(storeName)!;
    return {
      keyPath: def.keyPath,
      indexNames: createStringList(() => Array.from(def.indexes.keys())),
      createIndex: (indexName: string, keyPath: string, opts?: { unique?: boolean }) => {
        def.indexes.set(indexName, { keyPath, unique: Boolean(opts?.unique) });
        return { name: indexName, keyPath };
      },
      index: (indexName: string) => {
        const idx = def.indexes.get(indexName);
        if (!idx) throw new Error(`Index ${indexName} not found on ${storeName}`);
        return {
          getAll: (key?: any) => {
            const req: any = { result: undefined, onsuccess: null, onerror: null };
            txState?.startOp();
            queueMicrotask(() => {
              const all = Array.from(def.records.values());
              req.result = key !== undefined ? all.filter((r) => r?.[idx.keyPath] === key) : all;
              req.onsuccess?.({ target: req });
              txState?.finishOp();
            });
            return req;
          },
        };
      },
      get: (key: any) => {
        const req: any = { result: undefined, onsuccess: null, onerror: null };
        txState?.startOp();
        queueMicrotask(() => {
          req.result = def.records.get(key);
          req.onsuccess?.({ target: req });
          txState?.finishOp();
        });
        return req;
      },
      getAll: () => {
        const req: any = { result: undefined, onsuccess: null, onerror: null };
        txState?.startOp();
        queueMicrotask(() => {
          req.result = Array.from(def.records.values());
          req.onsuccess?.({ target: req });
          txState?.finishOp();
        });
        return req;
      },
      put: (val: any) => {
        const req: any = { result: undefined, onsuccess: null, onerror: null };
        txState?.startOp();
        queueMicrotask(() => {
          const k = val?.[def.keyPath];
          def.records.set(k, structuredClone(val));
          req.result = k;
          req.onsuccess?.({ target: req });
          txState?.finishOp();
        });
        return req;
      },
      clear: () => {
        const req: any = { result: undefined, onsuccess: null, onerror: null };
        txState?.startOp();
        queueMicrotask(() => {
          def.records.clear();
          req.onsuccess?.({ target: req });
          txState?.finishOp();
        });
        return req;
      },
    };
  };

  const makeDb = (): any => ({
    objectStoreNames: createStringList(() => Array.from(stores.keys())),
    createObjectStore: (name: string, opts: { keyPath: string }) => {
      stores.set(name, {
        keyPath: opts.keyPath,
        records: new Map(),
        indexes: new Map(),
      });
      return makeStoreHandle(name);
    },
    deleteObjectStore: (name: string) => {
      stores.delete(name);
    },
    transaction: (_storeNames: string | string[]) => {
      let pendingOps = 0;
      const tx: any = {
        oncomplete: null,
        onerror: null,
        onabort: null,
        objectStore: (name: string) => makeStoreHandle(name, txState),
      };
      const txState = {
        startOp: () => {
          pendingOps += 1;
        },
        finishOp: () => {
          pendingOps -= 1;
          if (pendingOps === 0) {
            queueMicrotask(() => {
              tx.oncomplete?.({ target: tx });
            });
          }
        },
      };
      return tx;
    },
    close: () => {},
    onversionchange: null,
  });

  const indexedDB = {
    open: (_name: string, version?: number) => {
      const req: any = {
        result: null,
        transaction: null,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };
      queueMicrotask(() => {
        const db = makeDb();
        req.result = db;
        const targetVersion = version ?? (currentVersion || 1);
        if (targetVersion > currentVersion) {
          const oldVersion = currentVersion;
          currentVersion = targetVersion;
          const upgradeTx = db.transaction(Array.from(stores.keys()));
          req.transaction = upgradeTx;
          req.onupgradeneeded?.({
            target: req,
            oldVersion,
            newVersion: targetVersion,
          });
          req.transaction = null;
        }
        req.onsuccess?.({ target: req });
      });
      return req;
    },
  };

  return { indexedDB, stores };
}

describe("SubTopic Types, Curriculum Utils & IDB v3 Constants", () => {
  beforeEach(async () => {
    await idbClear(STORES.SUBTOPICS);
    await idbClear(STORES.MCQS);
  });

  it("resolves English and Hindi SubTopic display names and strips leading serials", () => {
    expect(getSubTopicDisplayName({ title: "1. RPSC PYQ", hindiTitle: "आरपीएससी पुराने प्रश्न" })).toBe("RPSC PYQ");
    expect(getSubTopicSecondaryTitle({ title: "RPSC PYQ", hindiTitle: "आरपीएससी पुराने प्रश्न" })).toBe("आरपीएससी पुराने प्रश्न");
    expect(getSubTopicDisplayName({ title: "Untitled", hindiTitle: "RSSB PYQ" })).toBe("RSSB PYQ");
    expect(getSubTopicDisplayName({ title: "SubTopic 2: CET 2024", hindiTitle: "सब-टॉपिक 2 - सीईटी 2024" })).toBe("CET 2024");
    expect(getSubTopicSecondaryTitle({ title: "SubTopic 2: CET 2024", hindiTitle: "सब-टॉपिक 2 - सीईटी 2024" })).toBe("सीईटी 2024");
  });

  it("exposes STORES.SUBTOPICS and bumps LOCAL_DB_VERSION to >= 3", () => {
    expect(STORES.SUBTOPICS).toBe("subtopics");
    expect(LOCAL_DB_VERSION).toBeGreaterThanOrEqual(3);
  });

  it("persists and queries SubTopics and SubTopic-scoped MCQs in localDatabaseEngine", async () => {
    const st1: SubTopic = {
      id: "st-2",
      topicId: "t-1",
      chapterId: "c-1",
      subjectId: "s-1",
      title: "RSSB PYQ",
      hindiTitle: "आरएसएसबी",
      number: 2,
      questions: [],
    };
    const st2: SubTopic = {
      id: "st-1",
      topicId: "t-1",
      chapterId: "c-1",
      subjectId: "s-1",
      title: "RPSC PYQ",
      hindiTitle: "आरपीएससी",
      number: 1,
      questions: [],
    };
    const stOther: SubTopic = {
      id: "st-3",
      topicId: "t-2",
      chapterId: "c-1",
      subjectId: "s-1",
      title: "Other",
      hindiTitle: "अन्य",
      number: 1,
      questions: [],
    };

    await saveLocalSubTopics([st1, st2, stOther]);

    const allSubTopics = await getLocalSubTopics();
    expect(allSubTopics.map((s) => s.id)).toEqual(["st-1", "st-3", "st-2"]);

    const topic1SubTopics = await getLocalSubTopics("t-1");
    expect(topic1SubTopics.map((s) => s.id)).toEqual(["st-1", "st-2"]);

    const q1: Question = {
      id: "q-st-1",
      topicId: "t-1",
      subtopicId: "st-1",
      chapterId: "c-1",
      text: "Sample question",
      options: ["A", "B", "C", "D"],
      correctIndex: 0,
      explanation: "Exp",
    };
    const qUnassigned: Question = {
      id: "q-unassigned",
      topicId: "t-1",
      chapterId: "c-1",
      text: "Unassigned question",
      options: ["A", "B", "C", "D"],
      correctIndex: 1,
      explanation: "Exp",
    };

    await saveLocalMCQs([q1, qUnassigned]);
    const matched = await getLocalMCQsBySubTopic("st-1");
    expect(matched.map((q) => q.id)).toEqual(["q-st-1"]);
    expect(await getLocalMCQsBySubTopic("")).toEqual([]);

    // Compile-time verification of Topic, MCQSession, and UserQuestionsStore SubTopic fields
    const topic: Topic = {
      id: "t-1",
      chapterId: "c-1",
      title: "Topic",
      hindiTitle: "टॉपिक",
      subTopics: [st2, st1],
      questions: [],
    };
    const session: MCQSession = {
      title: "Session",
      questionIds: ["q-st-1"],
      source: "topic",
      topicId: "t-1",
      subtopicId: "st-1",
    };
    const store: UserQuestionsStore = {
      customQuestions: [],
      editedQuestions: {},
      deletedQuestionIds: [],
      customSubTopics: [st2],
      editedSubTopics: { "st-1": { title: "Updated" } },
      deletedSubTopicIds: ["st-3"],
    };
    expect(topic.subTopics?.length).toBe(2);
    expect(session.subtopicId).toBe("st-1");
    expect(store.deletedSubTopicIds).toEqual(["st-3"]);
  });
});

describe("IndexedDB v3 Upgrade & indexedDbCache SubTopic Persistence", () => {
  const originalWindow = (globalThis as any).window;
  const originalLocalStorage = (globalThis as any).localStorage;

  afterEach(() => {
    vi.resetModules();
    if (originalWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = originalWindow;
    }
    if (originalLocalStorage === undefined) {
      delete (globalThis as any).localStorage;
    } else {
      (globalThis as any).localStorage = originalLocalStorage;
    }
  });

  it("creates STORES.SUBTOPICS with 4 indexes and adds by_subtopicId to existing STORES.MCQS during v2 -> v3 upgrade", async () => {
    vi.resetModules();
    const { indexedDB, stores } = createFakeIndexedDB({
      initialVersion: 2,
      precreateMcqsWithoutSubtopicIndex: true,
    });
    const fakeLocalStorage = {
      getItem: (k: string) => (k === "disha2020_idb_migrated_v4" ? "true" : null),
      setItem: () => {},
    };
    (globalThis as any).window = { indexedDB };
    (globalThis as any).localStorage = fakeLocalStorage;

    const engine = await import("../src/utils/localDatabaseEngine");
    const db = await engine.openLocalDatabase();
    expect(db).not.toBeNull();

    const subtopicStore = stores.get(engine.STORES.SUBTOPICS);
    expect(subtopicStore).toBeDefined();
    expect(subtopicStore?.keyPath).toBe("id");
    expect(Array.from(subtopicStore?.indexes.keys() ?? [])).toEqual([
      "by_topicId",
      "by_chapterId",
      "by_subjectId",
      "by_order",
      "by_syncStatus",
    ]);
    expect(subtopicStore?.indexes.get("by_order")?.keyPath).toBe("number");

    const mcqStore = stores.get(engine.STORES.MCQS);
    expect(mcqStore?.indexes.has("by_subtopicId")).toBe(true);
    expect(mcqStore?.indexes.get("by_subtopicId")?.keyPath).toBe("subtopicId");
    expect(mcqStore?.indexes.has("by_syncStatus")).toBe(true);
  });

  it("preserves existing subTopics in saveCachedCurriculum when omitted and returns them in getCachedCurriculum", async () => {
    vi.resetModules();
    const { indexedDB } = createFakeIndexedDB({ initialVersion: 0 });
    const fakeLocalStorage = {
      getItem: (k: string) => (k === "disha2020_cache_migrated_v1" ? "true" : null),
      setItem: () => {},
    };
    (globalThis as any).window = { indexedDB };
    (globalThis as any).localStorage = fakeLocalStorage;

    const cache = await import("../src/utils/indexedDbCache");
    const subTopics: SubTopic[] = [
      {
        id: "st-cache-1",
        topicId: "t-1",
        chapterId: "c-1",
        subjectId: "s-1",
        title: "RPSC PYQ",
        hindiTitle: "आरपीएससी",
        number: 1,
        questions: [],
      },
    ];

    await cache.saveCachedCurriculum([], [], [], [], [], subTopics);

    const firstRead = await cache.getCachedCurriculum();
    expect(firstRead).not.toBeNull();
    expect(firstRead?.subTopics).toEqual(subTopics);

    // Calling saveCachedCurriculum without subTopics (undefined) must preserve existing subTopics
    await cache.saveCachedCurriculum(
      [{ id: "s-1", name: "Polity", hindiName: "राजव्यवस्था" }],
      [],
      [],
      [],
      []
    );

    const secondRead = await cache.getCachedCurriculum();
    expect(secondRead).not.toBeNull();
    expect(secondRead?.subjects).toHaveLength(1);
    expect(secondRead?.subTopics).toEqual(subTopics);
  });
});
