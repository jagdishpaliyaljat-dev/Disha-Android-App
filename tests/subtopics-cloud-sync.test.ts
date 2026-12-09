// @vitest-environment jsdom
// tests/subtopics-cloud-sync.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { UserQuestionsStore } from "../src/types";
import { idbClear, idbGet, idbPut, STORES } from "../src/utils/localDatabaseEngine";
import { clearIndexedDB } from "../src/utils/indexedDbCache";

const upsertMock = vi.fn().mockResolvedValue({ error: null });
const updateInMock = vi.fn().mockResolvedValue({ error: null });
const deleteEqMock = vi.fn().mockResolvedValue({ error: null });
const selectMock = vi.fn();
const tableRows: Record<string, any[]> = {};
const tableErrors: Record<string, any> = {};
let supabaseConfiguredFlag = true;

function makeSelectChain(table: string) {
  const filters: Array<{ col: string; val: any }> = [];
  const resolveRows = () => {
    const err = tableErrors[table] || null;
    if (err) return { data: null, error: err, count: null };
    let rows = [...(tableRows[table] || [])];
    for (const f of filters) {
      rows = rows.filter((r) => r[f.col] === f.val);
    }
    return { data: rows, error: null, count: rows.length };
  };
  const chain: any = {
    select: vi.fn((cols?: string) => {
      selectMock(table, cols);
      return chain;
    }),
    eq: vi.fn((col: string, val: any) => {
      filters.push({ col, val });
      return chain;
    }),
    is: vi.fn(() => chain),
    order: vi.fn(() => chain),
    limit: vi.fn(() => Promise.resolve(resolveRows())),
    maybeSingle: vi.fn(() => {
      const res = resolveRows();
      return Promise.resolve({ data: res.data?.[0] ?? null, error: res.error });
    }),
    range: vi.fn(() => Promise.resolve(resolveRows())),
    then: (onFulfilled: any, onRejected?: any) => Promise.resolve(resolveRows()).then(onFulfilled, onRejected),
  };
  return chain;
}

vi.mock("../src/lib/supabase", () => ({
  isSupabaseConfigured: () => supabaseConfiguredFlag,
  supabase: {
    from: vi.fn((table: string) => ({
      ...makeSelectChain(table),
      upsert: (payload: any, opts?: any) => {
        upsertMock(table, payload, opts);
        return Promise.resolve({ error: tableErrors[table] || null });
      },
      update: (payload: any) => ({
        in: (col: string, ids: string[]) => {
          updateInMock(table, payload, col, ids);
          return Promise.resolve({ error: tableErrors[table] || null });
        },
      }),
      delete: () => ({
        eq: (col: string, val: any) => {
          deleteEqMock(table, col, val);
          return Promise.resolve({ error: tableErrors[table] || null });
        },
      }),
    })),
  },
}));

describe("SubTopic Cloud Sync Service", () => {
  beforeEach(async () => {
    localStorage.clear();
    supabaseConfiguredFlag = true;
    upsertMock.mockClear();
    updateInMock.mockClear();
    deleteEqMock.mockClear();
    selectMock.mockClear();
    for (const k of Object.keys(tableRows)) delete tableRows[k];
    for (const k of Object.keys(tableErrors)) delete tableErrors[k];
    await Promise.all([
      idbClear(STORES.SUBJECTS),
      idbClear(STORES.CHAPTERS),
      idbClear(STORES.TOPICS),
      idbClear(STORES.SUBTOPICS),
      idbClear(STORES.MCQS),
      clearIndexedDB(),
    ]);
  });

  it("saveSubTopicToSupabase upserts subtopics row with topic_id, chapter_id, subject_id and updated_at", async () => {
    const { saveSubTopicToSupabase } = await import("../src/utils/supabaseSyncService");
    const res = await saveSubTopicToSupabase({
      id: "st_rpsc",
      topicId: "top_chauhan",
      chapterId: "ch_raj",
      subjectId: "sub_hist",
      title: "RPSC PYQ",
      hindiTitle: "RPSC PYQ",
      number: 1,
      questions: [],
    });
    expect(res.success).toBe(true);
    expect(res.cloudSynced).toBe(true);
    expect(upsertMock).toHaveBeenCalledWith(
      "subtopics",
      expect.objectContaining({
        id: "st_rpsc",
        topic_id: "top_chauhan",
        chapter_id: "ch_raj",
        subject_id: "sub_hist",
        name: "RPSC PYQ",
        updated_at: expect.any(String),
      }),
      expect.any(Object)
    );
    const savedLocal = await idbGet(STORES.SUBTOPICS, "st_rpsc");
    expect(savedLocal).toMatchObject({ id: "st_rpsc", isUserAdded: false, syncStatus: "synced" });
  });

  it("saveSubTopicToSupabase marks offline edits pending and fails on non-auth DB errors (23503/23502) for non-draft items", async () => {
    const { saveSubTopicToSupabase, getPendingCloudSyncCount } = await import("../src/utils/supabaseSyncService");

    // Offline edit to an already-synced sub-topic must set syncStatus: "pending" so it is picked up for later sync
    supabaseConfiguredFlag = false;
    const offlineRes = await saveSubTopicToSupabase({
      id: "st_existing_synced",
      topicId: "top_chauhan",
      chapterId: "ch_raj",
      subjectId: "sub_hist",
      title: "Offline Edited SubTopic",
      hindiTitle: "Offline Edited SubTopic",
      number: 1,
      isUserAdded: false,
      questions: [],
    });
    expect(offlineRes.success).toBe(true);
    expect(offlineRes.cloudSynced).toBe(false);
    const localPending = await idbGet(STORES.SUBTOPICS, "st_existing_synced");
    expect(localPending?.syncStatus).toBe("pending");
    expect(await getPendingCloudSyncCount({ customQuestions: [], deletedQuestionIds: [] })).toBe(1);

    // Non-auth DB error (e.g. 23503 FK violation) on a non-draft item must return success: false
    supabaseConfiguredFlag = true;
    tableErrors.subtopics = { code: "23503", message: "insert or update violates foreign key constraint" };
    const dbErrRes = await saveSubTopicToSupabase({
      id: "st_bad_fk",
      topicId: "top_missing",
      chapterId: "ch_raj",
      subjectId: "sub_hist",
      title: "Invalid FK",
      hindiTitle: "Invalid FK",
      number: 1,
      isUserAdded: false,
      questions: [],
    });
    expect(dbErrRes.success).toBe(false);
    expect(dbErrRes.cloudSynced).toBe(false);
    expect(dbErrRes.message).toContain("foreign key");
  });

  it("upsertQuestionsToSupabase includes subtopic_id when present and null when absent", async () => {
    const { upsertQuestionsToSupabase } = await import("../src/utils/supabaseSyncService");
    await upsertQuestionsToSupabase([
      {
        id: "q_sub_1",
        text: "Sample",
        options: ["A", "B", "C", "D"],
        correctIndex: 0,
        explanation: "",
        subjectId: "sub_hist",
        chapterId: "ch_raj",
        topicId: "top_chauhan",
        subtopicId: "st_rpsc",
      },
      {
        id: "q_sub_2",
        text: "Sample 2",
        options: ["A", "B", "C", "D"],
        correctIndex: 1,
        explanation: "",
        subjectId: "sub_hist",
        chapterId: "ch_raj",
        topicId: "top_chauhan",
      },
    ]);
    const questionCall = upsertMock.mock.calls.find(([t]) => t === "questions");
    expect(questionCall).toBeTruthy();
    const rows = questionCall![1];
    expect(rows[0].subtopic_id).toBe("st_rpsc");
    expect(rows[1].subtopic_id).toBeNull();
  });

  it("fetchSubTopicsFromSupabase filters by topicId and maps SubTopic rows", async () => {
    tableRows.subtopics = [
      {
        id: "st_1",
        topic_id: "top_1",
        chapter_id: "ch_1",
        subject_id: "sub_1",
        name: "RPSC",
        hindi_name: "आरपीएससी",
        order_index: 1,
        is_premium: true,
      },
      {
        id: "st_2",
        topic_id: "top_2",
        chapter_id: "ch_1",
        subject_id: "sub_1",
        name: "Other",
        hindi_name: "अन्य",
        order_index: 2,
        is_premium: false,
      },
    ];
    const { fetchSubTopicsFromSupabase } = await import("../src/utils/supabaseSyncService");
    const res = await fetchSubTopicsFromSupabase("top_1");
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({
      id: "st_1",
      topicId: "top_1",
      chapterId: "ch_1",
      subjectId: "sub_1",
      title: "RPSC",
      hindiTitle: "आरपीएससी",
      number: 1,
      isPremium: true,
      syncStatus: "synced",
    });
  });

  it("fetchQuestionsBySubTopic queries by subtopic_id and preserves subtopicId", async () => {
    tableRows.questions = [
      {
        id: "q_st_1",
        question: "SubTopic Question",
        options: ["A", "B", "C", "D"],
        correct_answer: 2,
        explanation: "Exp",
        subject_id: "sub_1",
        chapter_id: "ch_1",
        topic_id: "top_1",
        subtopic_id: "st_fetch_1",
        level: "medium",
        created_at: "2026-12-09T00:00:00.000Z",
      },
    ];
    const { fetchQuestionsBySubTopic } = await import("../src/utils/supabaseSyncService");
    const qs = await fetchQuestionsBySubTopic("st_fetch_1");
    expect(qs).toHaveLength(1);
    expect(qs[0].id).toBe("q_st_1");
    expect(qs[0].subtopicId).toBe("st_fetch_1");
  });

  it("deleteSubTopicFromSupabase deletes row by id and respects server errors for non-draft items", async () => {
    const { deleteSubTopicFromSupabase } = await import("../src/utils/supabaseSyncService");
    const okRes = await deleteSubTopicFromSupabase("st_del_1");
    expect(okRes.success).toBe(true);
    expect(okRes.cloudSynced).toBe(true);
    expect(deleteEqMock).toHaveBeenCalledWith("subtopics", "id", "st_del_1");

    tableErrors.subtopics = { message: "RLS denied" };
    const failRes = await deleteSubTopicFromSupabase("st_del_2");
    expect(failRes.success).toBe(false);
    expect(failRes.cloudSynced).toBe(false);
  });

  it("syncCurriculumAuthoritative and fetchFullAuthoritativeCurriculum include subTopics and subtopicId", async () => {
    tableRows.subjects = [{ id: "sub_1", name: "Hist", hindi_name: "इतिहास", order_index: 1 }];
    tableRows.chapters = [{ id: "ch_1", subject_id: "sub_1", name: "Ch1", hindi_name: "अध्याय 1", order_index: 1 }];
    tableRows.topics = [{ id: "top_1", chapter_id: "ch_1", subject_id: "sub_1", name: "Top1", hindi_name: "टॉपिक 1", order_index: 1 }];
    tableRows.subtopics = [
      { id: "st_1", topic_id: "top_1", chapter_id: "ch_1", subject_id: "sub_1", name: "RPSC PYQ", hindi_name: "RPSC PYQ", order_index: 1, is_premium: false },
    ];
    tableRows.questions = [
      {
        id: "q_sync_1",
        question: "Synced Q",
        options: ["A", "B", "C", "D"],
        correct_answer: 0,
        explanation: "",
        subject_id: "sub_1",
        chapter_id: "ch_1",
        topic_id: "top_1",
        subtopic_id: "st_1",
        level: "medium",
        created_at: "2026-12-09T00:00:00.000Z",
      },
    ];

    const { syncCurriculumAuthoritative, fetchFullAuthoritativeCurriculum } = await import("../src/utils/supabaseSyncService");
    const { loadUserQuestionsStore } = await import("../src/utils/questionsStorage");

    const syncRes = await syncCurriculumAuthoritative({ force: true });
    expect(syncRes.subTopicsCount).toBe(1);

    const store = loadUserQuestionsStore();
    expect(store.customSubTopics?.some((st) => st.id === "st_1" && st.questionCount === 1)).toBe(true);
    expect(store.cloudCacheQuestions?.find((q) => q.id === "q_sync_1")?.subtopicId).toBe("st_1");

    const full = await fetchFullAuthoritativeCurriculum();
    expect(full.subTopics.some((st) => st.id === "st_1")).toBe(true);
  });

  it("syncCurriculumAuthoritative preserves cached synced sub-topics when subtopics table returns PGRST205", async () => {
    const { syncCurriculumAuthoritative } = await import("../src/utils/supabaseSyncService");
    const { saveUserQuestionsStore, loadUserQuestionsStore } = await import("../src/utils/questionsStorage");

    const cachedSubTopic = {
      id: "st_cached_synced",
      topicId: "top_1",
      chapterId: "ch_1",
      subjectId: "sub_1",
      title: "Cached SubTopic",
      hindiTitle: "Cached SubTopic",
      number: 1,
      questions: [],
      isUserAdded: false,
      syncStatus: "synced" as const,
    };
    await idbPut(STORES.SUBTOPICS, cachedSubTopic);
    saveUserQuestionsStore({
      customSubjects: [],
      customChapters: [],
      customTopics: [],
      customSubTopics: [cachedSubTopic],
      customQuestions: [],
      deletedQuestionIds: [],
    });

    tableRows.subjects = [{ id: "sub_1", name: "Hist", hindi_name: "इतिहास", order_index: 1 }];
    tableRows.chapters = [{ id: "ch_1", subject_id: "sub_1", name: "Ch1", hindi_name: "अध्याय 1", order_index: 1 }];
    tableRows.topics = [{ id: "top_1", chapter_id: "ch_1", subject_id: "sub_1", name: "Top1", hindi_name: "टॉपिक 1", order_index: 1 }];
    tableRows.questions = [];
    tableErrors.subtopics = { code: "PGRST205", message: "Could not find the table 'public.subtopics' in the schema cache" };

    const syncRes = await syncCurriculumAuthoritative({ force: true });
    expect(syncRes.prunedSubTopics).toBe(0);
    expect(await idbGet(STORES.SUBTOPICS, "st_cached_synced")).not.toBeNull();
    expect(loadUserQuestionsStore().customSubTopics?.some((st) => st.id === "st_cached_synced")).toBe(true);
  });

  it("moveQuestionsInSupabase clears subtopic_id when targetSubtopicId is omitted and sets it when provided", async () => {
    const { moveQuestionsInSupabase } = await import("../src/utils/supabaseSyncService");

    await idbPut(STORES.MCQS, {
      id: "q_move_1",
      text: "Move 1",
      options: ["A", "B", "C", "D"],
      correctIndex: 0,
      explanation: "",
      subjectId: "sub_1",
      chapterId: "ch_1",
      topicId: "top_1",
      subtopicId: "st_old",
    });

    const clearRes = await moveQuestionsInSupabase(["q_move_1"], "ch_2", "top_2", "sub_1");
    expect(clearRes.success).toBe(true);
    expect(updateInMock).toHaveBeenCalledWith(
      "questions",
      expect.objectContaining({
        chapter_id: "ch_2",
        topic_id: "top_2",
        subtopic_id: null,
      }),
      "id",
      ["q_move_1"]
    );
    const afterClear = await idbGet(STORES.MCQS, "q_move_1");
    expect(afterClear?.subtopicId).toBeUndefined();

    const setRes = await moveQuestionsInSupabase(["q_move_1"], "ch_2", "top_2", "sub_1", undefined, "st_new");
    expect(setRes.success).toBe(true);
    expect(updateInMock).toHaveBeenLastCalledWith(
      "questions",
      expect.objectContaining({
        chapter_id: "ch_2",
        topic_id: "top_2",
        subtopic_id: "st_new",
      }),
      "id",
      ["q_move_1"]
    );
    const afterSet = await idbGet(STORES.MCQS, "q_move_1");
    expect(afterSet?.subtopicId).toBe("st_new");
  });

  it("getPendingCloudSyncCount and executeSupabaseBulkSync sync pending customSubTopics and editedSubTopics", async () => {
    const { getPendingCloudSyncCount, executeSupabaseBulkSync } = await import("../src/utils/supabaseSyncService");
    const { saveUserQuestionsStore } = await import("../src/utils/questionsStorage");

    const store: UserQuestionsStore = {
      customSubjects: [],
      customChapters: [],
      customTopics: [],
      customSubTopics: [
        {
          id: "st_pending_1",
          topicId: "top_1",
          chapterId: "ch_1",
          subjectId: "sub_1",
          title: "Pending SubTopic",
          hindiTitle: "Pending SubTopic",
          number: 1,
          questions: [],
          isUserAdded: true,
          syncStatus: "pending",
        },
      ],
      editedSubTopics: {
        st_edited_1: {
          id: "st_edited_1",
          topicId: "top_1",
          chapterId: "ch_1",
          subjectId: "sub_1",
          title: "Edited SubTopic",
          hindiTitle: "Edited SubTopic",
          number: 2,
          questions: [],
        },
      },
      customQuestions: [],
      editedQuestions: {},
      deletedQuestionIds: [],
      cloudCacheQuestions: [],
    };
    saveUserQuestionsStore(store);

    expect(await getPendingCloudSyncCount(store)).toBe(2);

    const res = await executeSupabaseBulkSync(store);
    expect(res.success).toBe(true);
    expect(res.totalImported).toBe(2);
    expect(upsertMock).toHaveBeenCalledWith(
      "subtopics",
      expect.objectContaining({ id: "st_pending_1" }),
      expect.any(Object)
    );
    expect(upsertMock).toHaveBeenCalledWith(
      "subtopics",
      expect.objectContaining({ id: "st_edited_1" }),
      expect.any(Object)
    );
    expect(res.updatedStore?.editedSubTopics).toEqual({});
    expect(res.updatedStore?.customSubTopics?.[0]).toMatchObject({
      id: "st_pending_1",
      isUserAdded: false,
      syncStatus: "synced",
    });
    expect(await getPendingCloudSyncCount(res.updatedStore)).toBe(0);
  });

  it("fetchQuestionsByTopic selects updated_at and emits explicit subtopicId: undefined when subtopic_id is null", async () => {
    tableRows.questions = [
      {
        id: "q_null_sub_1",
        question: "Detached Question",
        options: ["A", "B", "C", "D"],
        correct_answer: 1,
        explanation: "Exp",
        subject_id: "sub_1",
        chapter_id: "ch_1",
        topic_id: "top_null_sub",
        subtopic_id: null,
        level: "medium",
        created_at: "2026-12-08T00:00:00.000Z",
        updated_at: "2026-12-09T12:00:00.000Z",
      },
    ];
    const { fetchQuestionsByTopic } = await import("../src/utils/supabaseSyncService");
    const qs = await fetchQuestionsByTopic("top_null_sub");
    expect(selectMock).toHaveBeenCalledWith("questions", expect.stringContaining("updated_at"));
    expect(qs).toHaveLength(1);
    expect("subtopicId" in qs[0]).toBe(true);
    expect(qs[0].subtopicId).toBeUndefined();
    expect(qs[0].updatedAt).toBe("2026-12-09T12:00:00.000Z");
  });
});
