// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  executeSupabaseBulkSync,
  getPendingCloudSyncCount,
} from "../src/utils/supabaseSyncService";
import {
  loadUserQuestionsStore,
  saveUserQuestionsStore,
} from "../src/utils/questionsStorage";
import { openLocalDatabase, idbClear, STORES } from "../src/utils/localDatabaseEngine";
import type { Question, UserQuestionsStore } from "../src/types";

const { mockUpsert } = vi.hoisted(() => ({
  mockUpsert: vi.fn(),
}));

vi.mock("../src/lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  supabase: {
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: { id: "admin-1", email: "jagdishpaliyaljat@gmail.com" } },
        error: null,
      })),
      getSession: vi.fn(async () => ({
        data: { session: { user: { id: "admin-1", email: "jagdishpaliyaljat@gmail.com" } } },
        error: null,
      })),
    },
    from: vi.fn(() => ({
      upsert: mockUpsert,
      select: vi.fn(() => ({
        in: vi.fn(async () => ({ data: [], error: null })),
      })),
    })),
  },
}));

describe("Cloud Sync Recovery & Pending Push", () => {
  beforeEach(async () => {
    localStorage.clear();
    try {
      await openLocalDatabase();
      await Promise.all([
        idbClear(STORES.SUBJECTS),
        idbClear(STORES.CHAPTERS),
        idbClear(STORES.TOPICS),
        idbClear(STORES.MCQS),
      ]);
    } catch {}
    mockUpsert.mockReset();
    mockUpsert.mockResolvedValue({ data: null, error: null });
  });

  it("returns 0 pending and succeeds immediately when no pending records exist", async () => {
    const emptyStore: UserQuestionsStore = {
      customQuestions: [],
      editedQuestions: {},
      deletedQuestionIds: [],
      cloudCacheQuestions: [
        {
          id: "q_synced_1",
          subjectId: "s1",
          chapterId: "c1",
          topicId: "t1",
          text: "Already synced?",
          options: ["A", "B", "C", "D"],
          correctIndex: 0,
          explanation: "Yes",
          syncStatus: "synced",
          isUserAdded: false,
        },
      ],
    };
    saveUserQuestionsStore(emptyStore);

    expect(await getPendingCloudSyncCount(emptyStore)).toBe(0);

    const res = await executeSupabaseBulkSync(emptyStore);
    expect(res.success).toBe(true);
    expect(res.totalImported).toBe(0);
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it("pushes pending local questions to Supabase and reconciles them into synced cloudCacheQuestions", async () => {
    const pendingQ: Question = {
      id: "q_pending_1",
      subjectId: "sub_hist",
      chapterId: "chap_1",
      topicId: "top_1",
      text: "Where was Kali Bangan located?",
      options: ["Hanumangarh", "Jaipur", "Jodhpur", "Udaipur"],
      correctIndex: 0,
      explanation: "Hanumangarh district",
      isUserAdded: true,
      syncStatus: "pending",
    };

    const store: UserQuestionsStore = {
      customQuestions: [pendingQ],
      editedQuestions: {},
      deletedQuestionIds: [],
      cloudCacheQuestions: [],
    };
    saveUserQuestionsStore(store);

    expect(await getPendingCloudSyncCount(store)).toBe(1);

    const progressEvents: any[] = [];
    const res = await executeSupabaseBulkSync(store, (p) => progressEvents.push(p));

    expect(res.success).toBe(true);
    expect(res.totalImported).toBe(1);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    expect(res.updatedStore?.customQuestions).toHaveLength(0);
    expect(res.updatedStore?.cloudCacheQuestions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "q_pending_1",
          syncStatus: "synced",
          isUserAdded: false,
        }),
      ])
    );

    const persisted = loadUserQuestionsStore();
    expect(persisted.customQuestions).toHaveLength(0);
    expect(await getPendingCloudSyncCount(persisted)).toBe(0);
    expect(progressEvents.some((p) => p.status === "success")).toBe(true);
  });

  it("keeps pending questions intact in customQuestions if Supabase upsert fails", async () => {
    mockUpsert.mockResolvedValue({
      data: null,
      error: { message: "Supabase request timed out after 30s", code: "TIMEOUT" },
    });

    const pendingQ: Question = {
      id: "q_pending_fail",
      subjectId: "sub_hist",
      chapterId: "chap_1",
      topicId: "top_1",
      text: "Pending question?",
      options: ["A", "B", "C", "D"],
      correctIndex: 1,
      explanation: "Exp",
      isUserAdded: true,
      syncStatus: "pending",
    };

    const store: UserQuestionsStore = {
      customQuestions: [pendingQ],
      editedQuestions: {},
      deletedQuestionIds: [],
      cloudCacheQuestions: [],
    };
    saveUserQuestionsStore(store);

    const res = await executeSupabaseBulkSync(store);
    expect(res.success).toBe(false);
    expect(res.errorDetails.length).toBeGreaterThan(0);
    expect(res.updatedStore?.customQuestions).toHaveLength(1);
    expect(await getPendingCloudSyncCount(res.updatedStore)).toBe(1);
  });

  it("clears editedSubjects, editedChapters, and editedTopics after successful cloud sync", async () => {
    const store: UserQuestionsStore = {
      customQuestions: [],
      editedQuestions: {},
      deletedQuestionIds: [],
      cloudCacheQuestions: [],
      customSubjects: [
        {
          id: "sub_1",
          name: "History",
          hindiName: "इतिहास",
          icon: "book",
          color: "#8B1E3F",
          order: 1,
          isUserAdded: false,
          syncStatus: "synced",
        },
      ],
      editedSubjects: {
        sub_1: {
          id: "sub_1",
          name: "Rajasthan History",
          hindiName: "राजस्थान इतिहास",
          icon: "book",
          color: "#8B1E3F",
          order: 2,
        },
      },
      editedChapters: {
        chap_1: {
          id: "chap_1",
          subjectId: "sub_1",
          title: "Ancient Sites",
          hindiTitle: "प्राचीन स्थल",
          number: 1,
          topics: [],
        },
      },
      editedTopics: {
        top_1: {
          id: "top_1",
          subjectId: "sub_1",
          chapterId: "chap_1",
          title: "Kalibangan",
          hindiTitle: "कालीबंगा",
          number: 1,
        },
      },
    };
    saveUserQuestionsStore(store);

    expect(await getPendingCloudSyncCount(store)).toBe(3);

    const res = await executeSupabaseBulkSync(store);
    expect(res.success).toBe(true);
    expect(res.totalImported).toBe(3);
    expect(mockUpsert).toHaveBeenCalledTimes(3);
    expect(res.updatedStore?.editedSubjects).toEqual({});
    expect(res.updatedStore?.editedChapters).toEqual({});
    expect(res.updatedStore?.editedTopics).toEqual({});
    expect(res.updatedStore?.customSubjects?.[0]).toEqual(
      expect.objectContaining({
        id: "sub_1",
        name: "Rajasthan History",
        syncStatus: "synced",
        isUserAdded: false,
      })
    );
    expect(await getPendingCloudSyncCount(res.updatedStore)).toBe(0);
  });
});
