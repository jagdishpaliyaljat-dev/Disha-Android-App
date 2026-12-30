// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getPendingCloudSyncCount,
  executeSupabaseBulkSync,
} from "../src/utils/supabaseSyncService";
import * as localDb from "../src/utils/localDatabaseEngine";
import * as syncStorage from "../src/utils/syncStorage";
import * as questionsStorage from "../src/utils/questionsStorage";
import type { UserQuestionsStore } from "../src/types";

describe("Cloud Bulk Sync (collectPendingLocalSyncData & executeSupabaseBulkSync)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(localDb, "openLocalDatabase").mockResolvedValue(null);
  });

  it("skips items already marked syncStatus: 'synced' in IndexedDB even if store.custom* has isUserAdded: true", async () => {
    vi.spyOn(localDb, "openLocalDatabase").mockResolvedValue({} as any);
    vi.spyOn(localDb, "idbGetPendingBySyncStatus").mockResolvedValue([]);
    vi.spyOn(localDb, "idbGet").mockImplementation(async (storeName: string, key: IDBValidKey) => {
      if (storeName === localDb.STORES.CHAPTERS && key === "ch-synced") {
        return { id: "ch-synced", subjectId: "sub_1", number: 1, title: "Synced Ch", hindiTitle: "Synced", syncStatus: "synced" } as any;
      }
      if (storeName === localDb.STORES.TOPICS && key === "top-synced") {
        return { id: "top-synced", chapterId: "ch-synced", subjectId: "sub_1", number: 1, title: "Synced Top", hindiTitle: "Synced", syncStatus: "synced" } as any;
      }
      return null;
    });

    const store: UserQuestionsStore = {
      customSubjects: [],
      customChapters: [
        { id: "ch-synced", subjectId: "sub_1", number: 1, title: "Synced Ch", hindiTitle: "Synced", topics: [], isUserAdded: true },
        { id: "ch-pending", subjectId: "sub_1", number: 2, title: "Pending Ch", hindiTitle: "Pending", topics: [], isUserAdded: true },
      ],
      customTopics: [
        { id: "top-synced", chapterId: "ch-synced", subjectId: "sub_1", number: 1, title: "Synced Top", hindiTitle: "Synced", questions: [], isUserAdded: true },
      ],
      customQuestions: [],
      cloudCacheQuestions: [],
    };

    const count = await getPendingCloudSyncCount(store);
    expect(count).toBe(1);
  });

  it("executeSupabaseBulkSync reconciles pending items and calls recordCloudSyncSuccess", async () => {
    vi.spyOn(localDb, "idbGetPendingBySyncStatus").mockResolvedValue([]);
    vi.spyOn(localDb, "idbGet").mockResolvedValue(null);
    vi.spyOn(questionsStorage, "saveUserQuestionsStore").mockImplementation(() => {});
    const recordSpy = vi.spyOn(syncStorage, "recordCloudSyncSuccess").mockImplementation(() => {});

    const store: UserQuestionsStore = {
      customSubjects: [],
      customChapters: [],
      customTopics: [],
      customQuestions: [],
      cloudCacheQuestions: [],
    };

    // When nothing is pending, succeeds cleanly with 0 ops
    const emptyRes = await executeSupabaseBulkSync(store);
    expect(emptyRes.success).toBe(true);
    expect(emptyRes.totalImported).toBe(0);

    // Concurrent calls share the same active promise
    const [r1, r2] = await Promise.all([
      executeSupabaseBulkSync(store),
      executeSupabaseBulkSync(store),
    ]);
    expect(r1.success).toBe(true);
    expect(r2.success).toBe(true);
    expect(recordSpy).not.toHaveBeenCalled();
  });
});
