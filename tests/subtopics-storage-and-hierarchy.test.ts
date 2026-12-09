// tests/subtopics-storage-and-hierarchy.test.ts
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  getCombinedChapters,
  addSubTopic,
  editSubTopic,
  deleteSubTopic,
  deleteTopic,
  deleteChapter,
  deleteSubject,
  fetchSubTopicQuestionsOnDemand,
  saveUserQuestionsStore,
  mergeQuestionsIntoStore,
  hydrateUserQuestionsStoreFromIndexedDB,
  applySnapshotPayloadForTest,
} from "../src/utils/questionsStorage";
import * as indexedDbCache from "../src/utils/indexedDbCache";
import * as indexedDbV5 from "../src/services/snapshot/indexedDbV5";
import * as supabaseLib from "../src/lib/supabase";
import type { UserQuestionsStore } from "../src/types";

const baseStore = (): UserQuestionsStore => ({
  customSubjects: [{ id: "sub_hist", name: "Rajasthan History", hindiName: "राजस्थान इतिहास" }],
  customChapters: [{ id: "ch_raj", subjectId: "sub_hist", number: 1, title: "Rajvansh", hindiTitle: "राजवंश", topics: [] }],
  customTopics: [{ id: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist", number: 1, title: "Chauhan", hindiTitle: "चौहान", questions: [] }],
  customSubTopics: [
    { id: "st_rpsc", topicId: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist", number: 1, title: "RPSC PYQ", hindiTitle: "RPSC PYQ", questions: [] },
    { id: "st_rssb", topicId: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist", number: 2, title: "RSSB PYQ", hindiTitle: "RSSB PYQ", questions: [] },
  ],
  customQuestions: [
    { id: "q1", text: "Q1", options: ["A", "B", "C", "D"], correctIndex: 0, explanation: "", subjectId: "sub_hist", chapterId: "ch_raj", topicId: "top_chauhan", subtopicId: "st_rpsc" },
    { id: "q2", text: "Q2", options: ["A", "B", "C", "D"], correctIndex: 1, explanation: "", subjectId: "sub_hist", chapterId: "ch_raj", topicId: "top_chauhan", subtopicId: "st_rssb" },
    { id: "q3", text: "Q3", options: ["A", "B", "C", "D"], correctIndex: 2, explanation: "", subjectId: "sub_hist", chapterId: "ch_raj", topicId: "top_chauhan" },
  ],
  deletedQuestionIds: [],
});

describe("SubTopic Storage & Hierarchy", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("attaches subTopics under Topic and does not double-count questions attached to subtopics in topic or chapter totals", () => {
    const chapters = getCombinedChapters(baseStore());
    const raj = chapters.find((c) => c.id === "ch_raj")!;
    const chauhan = raj.topics.find((t) => t.id === "top_chauhan")!;
    expect(chauhan.subTopics?.map((s) => s.id)).toEqual(["st_rpsc", "st_rssb"]);
    expect(chauhan.subTopics?.[0].questions.map((q) => q.id)).toEqual(["q1"]);
    expect(chauhan.subTopics?.[1].questions.map((q) => q.id)).toEqual(["q2"]);
    expect(chauhan.questions.length).toBe(3);
    expect(chauhan.questionCount).toBe(3);
    expect(raj.questionCount).toBe(3);
  });

  it("deleteSubTopic detaches subtopicId from questions without deleting MCQs", () => {
    const next = deleteSubTopic(baseStore(), "st_rpsc");
    const chapters = getCombinedChapters(next);
    const chauhan = chapters.find((c) => c.id === "ch_raj")!.topics.find((t) => t.id === "top_chauhan")!;
    expect(chauhan.subTopics?.map((s) => s.id)).toEqual(["st_rssb"]);
    expect(chauhan.questions.length).toBe(3);
    const q1 = chauhan.questions.find((q) => q.id === "q1")!;
    expect(q1.subtopicId).toBeUndefined();
  });

  it("preserves customSubTopics and live subtopicId during legacy applySnapshotPayload", () => {
    const current: UserQuestionsStore = {
      ...baseStore(),
      cloudCacheQuestions: baseStore().customQuestions,
      customQuestions: [],
    };
    const next = applySnapshotPayloadForTest(
      {
        subjects: current.customSubjects,
        chapters: current.customChapters,
        topics: current.customTopics,
        mcqs: [{ id: "q1", text: "Q1", options: ["A", "B", "C", "D"], correctIndex: 0, topicId: "top_chauhan" }],
      },
      current
    );
    expect(next.customSubTopics?.length).toBe(2);
    expect(next.cloudCacheQuestions?.find((q) => q.id === "q1")?.subtopicId).toBe("st_rpsc");
  });

  it("addSubTopic and editSubTopic normalize and persist SubTopic metadata", () => {
    const added = addSubTopic(baseStore(), {
      id: "st_custom",
      topicId: "top_chauhan",
      chapterId: "ch_raj",
      title: "Ajmer Chauhan",
      hindiTitle: "अजमेर चौहान",
      questions: [],
    });
    const edited = editSubTopic(added, {
      id: "st_custom",
      topicId: "top_chauhan",
      chapterId: "ch_raj",
      title: "Ajmer Chauhan Updated",
      hindiTitle: "अजमेर चौहान अपडेट",
      questions: [],
    });
    const chauhan = getCombinedChapters(edited).find((c) => c.id === "ch_raj")!.topics.find((t) => t.id === "top_chauhan")!;
    expect(chauhan.subTopics?.find((s) => s.id === "st_custom")?.title).toBe("Ajmer Chauhan Updated");
  });

  it("cascades Topic.isPremium to child SubTopics and sorts subTopics by number", () => {
    const store = baseStore();
    store.customTopics![0] = { ...store.customTopics![0], isPremium: true };
    store.customSubTopics = [
      { id: "st_b", topicId: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist", number: 2, title: "Second", hindiTitle: "दूसरा", questions: [] },
      { id: "st_a", topicId: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist", number: 1, title: "First", hindiTitle: "पहला", questions: [] },
    ];
    const chauhan = getCombinedChapters(store).find((c) => c.id === "ch_raj")!.topics.find((t) => t.id === "top_chauhan")!;
    expect(chauhan.subTopics?.map((s) => s.id)).toEqual(["st_a", "st_b"]);
    expect(chauhan.subTopics?.every((s) => s.isPremium === true)).toBe(true);
  });

  it("deleteTopic, deleteChapter, and deleteSubject remove orphaned customSubTopics", () => {
    const afterTopic = deleteTopic(baseStore(), "top_chauhan");
    expect(afterTopic.customSubTopics?.length).toBe(0);
    expect(afterTopic.deletedSubTopicIds).toEqual(expect.arrayContaining(["st_rpsc", "st_rssb"]));

    const afterChapter = deleteChapter(baseStore(), "ch_raj");
    expect(afterChapter.customSubTopics?.length).toBe(0);
    expect(afterChapter.deletedSubTopicIds).toEqual(expect.arrayContaining(["st_rpsc", "st_rssb"]));

    const afterSubject = deleteSubject(baseStore(), "sub_hist");
    expect(afterSubject.customSubTopics?.length).toBe(0);
    expect(afterSubject.deletedSubTopicIds).toEqual(expect.arrayContaining(["st_rpsc", "st_rssb"]));
  });

  it("fetchSubTopicQuestionsOnDemand returns matching questions from store and empty array for unknown subtopic", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(false);
    saveUserQuestionsStore(baseStore());
    const rpscQs = await fetchSubTopicQuestionsOnDemand("st_rpsc");
    expect(rpscQs.map((q) => q.id)).toEqual(["q1"]);

    const emptyQs = await fetchSubTopicQuestionsOnDemand("st_nonexistent");
    expect(emptyQs).toEqual([]);
  });

  it("addSubTopic and editSubTopic strip embedded questions arrays to prevent localStorage bloat while preserving questionCount", () => {
    const sampleQ = baseStore().customQuestions[0];
    const added = addSubTopic(baseStore(), {
      id: "st_lean",
      topicId: "top_chauhan",
      chapterId: "ch_raj",
      title: "Lean SubTopic",
      hindiTitle: "लीन उप-विषय",
      questions: [sampleQ],
    });
    const addedEntry = added.customSubTopics?.find((s) => s.id === "st_lean")!;
    expect(addedEntry.questions).toEqual([]);
    expect(addedEntry.questionCount).toBe(1);

    const edited = editSubTopic(added, {
      id: "st_lean",
      topicId: "top_chauhan",
      chapterId: "ch_raj",
      subjectId: "sub_hist",
      title: "Lean SubTopic Edited",
      hindiTitle: "लीन उप-विषय",
      questions: [sampleQ, baseStore().customQuestions[1]],
    });
    const editedEntry = edited.customSubTopics?.find((s) => s.id === "st_lean")!;
    const editedMapEntry = edited.editedSubTopics?.["st_lean"];
    expect(editedEntry.questions).toEqual([]);
    expect(editedEntry.questionCount).toBe(2);
    expect(editedMapEntry?.questions).toEqual([]);
  });

  it("strips deletedSubTopicIds and preserves live subtopicId across both merge and non-merge snapshot updates", () => {
    const current: UserQuestionsStore = {
      ...baseStore(),
      cloudCacheQuestions: baseStore().customQuestions,
      customQuestions: [],
      deletedSubTopicIds: ["st_rssb"],
    };

    const nonMergeNext = applySnapshotPayloadForTest(
      {
        subjects: current.customSubjects,
        chapters: current.customChapters,
        topics: current.customTopics,
        subtopics: current.customSubTopics,
        mcqs: [
          { id: "q1", text: "Q1", options: ["A", "B", "C", "D"], correctIndex: 0, topicId: "top_chauhan" },
          { id: "q2", text: "Q2", options: ["A", "B", "C", "D"], correctIndex: 1, topicId: "top_chauhan", subtopicId: "st_rssb" },
        ],
      },
      current,
      false
    );
    expect(nonMergeNext.cloudCacheQuestions?.find((q) => q.id === "q1")?.subtopicId).toBe("st_rpsc");
    expect(nonMergeNext.cloudCacheQuestions?.find((q) => q.id === "q2")?.subtopicId).toBeUndefined();
    expect(nonMergeNext.customSubTopics?.some((s) => s.id === "st_rssb")).toBe(false);

    const mergeNext = applySnapshotPayloadForTest(
      {
        subjects: current.customSubjects,
        chapters: current.customChapters,
        topics: current.customTopics,
        mcqs: [
          { id: "q2", text: "Q2", options: ["A", "B", "C", "D"], correctIndex: 1, topicId: "top_chauhan", subtopicId: "st_rssb" },
        ],
      },
      current,
      true
    );
    expect(mergeNext.cloudCacheQuestions?.find((q) => q.id === "q2")?.subtopicId).toBeUndefined();
  });

  it("quizpro-db-v5 hydration normalizes subtopic_id, preserves live subtopicId, and strips deletedSubTopicIds", async () => {
    const store = baseStore();
    saveUserQuestionsStore({
      ...store,
      cloudCacheQuestions: store.customQuestions,
      customQuestions: [],
      deletedSubTopicIds: ["st_rssb"],
    });

    const v5Mcqs = Array.from({ length: 500 }, (_, i) => {
      if (i === 0) {
        return { id: "q1", text: "Q1", options: ["A", "B", "C", "D"], correctIndex: 0, topicId: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist" };
      }
      if (i === 1) {
        return { id: "q2", text: "Q2", options: ["A", "B", "C", "D"], correctIndex: 1, topicId: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist", subtopic_id: "st_rssb" };
      }
      if (i === 2) {
        return { id: "q_v5_sub", text: "Q V5", options: ["A", "B", "C", "D"], correctIndex: 0, topicId: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist", subtopic_id: "st_rpsc" };
      }
      return { id: `q_pad_${i}`, text: `Q ${i}`, options: ["A", "B", "C", "D"], correctIndex: 0, topicId: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist" };
    });

    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(false);
    vi.spyOn(indexedDbV5, "getAllRecords").mockImplementation(async (storeName) => {
      if (storeName === indexedDbV5.SNAPSHOT_STORES.MCQS) return v5Mcqs;
      if (storeName === indexedDbV5.SNAPSHOT_STORES.SUBJECTS) return store.customSubjects || [];
      if (storeName === indexedDbV5.SNAPSHOT_STORES.CHAPTERS) return store.customChapters || [];
      if (storeName === indexedDbV5.SNAPSHOT_STORES.TOPICS) return store.customTopics || [];
      return [];
    });

    const hydrated = await hydrateUserQuestionsStoreFromIndexedDB();
    expect(hydrated.cloudCacheQuestions?.find((q) => q.id === "q1")?.subtopicId).toBe("st_rpsc");
    expect(hydrated.cloudCacheQuestions?.find((q) => q.id === "q2")?.subtopicId).toBeUndefined();
    expect(hydrated.cloudCacheQuestions?.find((q) => q.id === "q_v5_sub")?.subtopicId).toBe("st_rpsc");
  });

  it("mergeQuestionsIntoStore clears stale subtopicId when newer incoming wins and blocks stale IDB cache overwrites", () => {
    const store = baseStore();
    saveUserQuestionsStore({
      ...store,
      customQuestions: [],
      cloudCacheQuestions: [
        {
          id: "q_synced_newer",
          text: "Synced Q",
          options: ["A", "B", "C", "D"],
          correctIndex: 0,
          explanation: "",
          subjectId: "sub_hist",
          chapterId: "ch_raj",
          topicId: "top_chauhan",
          subtopicId: "st_rpsc",
          isUserAdded: false,
          syncStatus: "synced",
          updatedAt: "2026-12-08T00:00:00.000Z",
        },
        {
          id: "q_newer_moved",
          text: "Newer Moved Q",
          options: ["A", "B", "C", "D"],
          correctIndex: 0,
          explanation: "",
          subjectId: "sub_hist",
          chapterId: "ch_raj",
          topicId: "top_chauhan",
          subtopicId: "st_rpsc",
          isUserAdded: false,
          syncStatus: "synced",
          updatedAt: "2026-12-10T00:00:00.000Z",
        },
        {
          id: "q_newer_detached",
          text: "Newer Detached Q",
          options: ["A", "B", "C", "D"],
          correctIndex: 0,
          explanation: "",
          subjectId: "sub_hist",
          chapterId: "ch_raj",
          topicId: "top_chauhan",
          isUserAdded: false,
          syncStatus: "synced",
          updatedAt: "2026-12-10T00:00:00.000Z",
        },
        {
          id: "q_local_pending",
          text: "Pending Q",
          options: ["A", "B", "C", "D"],
          correctIndex: 0,
          explanation: "",
          subjectId: "sub_hist",
          chapterId: "ch_raj",
          topicId: "top_chauhan",
          subtopicId: "st_rpsc",
          isUserAdded: false,
          syncStatus: "pending",
          updatedAt: "2026-12-08T00:00:00.000Z",
        },
      ],
    });

    const updated = mergeQuestionsIntoStore([
      {
        id: "q_synced_newer",
        text: "Synced Q",
        options: ["A", "B", "C", "D"],
        correctIndex: 0,
        explanation: "",
        subjectId: "sub_hist",
        chapterId: "ch_raj",
        topicId: "top_chauhan",
        subtopicId: undefined,
        isUserAdded: false,
        updatedAt: "2026-12-09T00:00:00.000Z",
      },
      {
        id: "q_newer_moved",
        text: "Stale Cached Text",
        options: ["A", "B", "C", "D"],
        correctIndex: 0,
        explanation: "",
        subjectId: "sub_hist",
        chapterId: "ch_raj",
        topicId: "top_chauhan",
        subtopicId: undefined,
        isUserAdded: false,
        updatedAt: "2026-12-08T00:00:00.000Z",
      },
      {
        id: "q_newer_detached",
        text: "Stale Cached Detached",
        options: ["A", "B", "C", "D"],
        correctIndex: 0,
        explanation: "",
        subjectId: "sub_hist",
        chapterId: "ch_raj",
        topicId: "top_chauhan",
        subtopicId: "st_old_cache",
        isUserAdded: false,
        updatedAt: "2026-12-08T00:00:00.000Z",
      },
      {
        id: "q_local_pending",
        text: "Pending Q",
        options: ["A", "B", "C", "D"],
        correctIndex: 0,
        explanation: "",
        subjectId: "sub_hist",
        chapterId: "ch_raj",
        topicId: "top_chauhan",
        subtopicId: undefined,
        isUserAdded: false,
        updatedAt: "2026-12-09T00:00:00.000Z",
      },
    ]);

    const newerQ = updated.cloudCacheQuestions?.find((q) => q.id === "q_synced_newer")!;
    const movedQ = updated.cloudCacheQuestions?.find((q) => q.id === "q_newer_moved")!;
    const detachedQ = updated.cloudCacheQuestions?.find((q) => q.id === "q_newer_detached")!;
    const pendingQ = updated.cloudCacheQuestions?.find((q) => q.id === "q_local_pending")!;
    expect(newerQ.subtopicId).toBeUndefined();
    expect("subtopicId" in newerQ).toBe(false);
    expect(movedQ.subtopicId).toBe("st_rpsc");
    expect(movedQ.text).toBe("Newer Moved Q");
    expect(detachedQ.subtopicId).toBeUndefined();
    expect("subtopicId" in detachedQ).toBe(false);
    expect(pendingQ.subtopicId).toBe("st_rpsc");
  });

  it("hydrateUserQuestionsStoreFromIndexedDB preserves pending and user-added customSubTopics including pending edits on cached IDs", async () => {
    const store = baseStore();
    saveUserQuestionsStore({
      ...store,
      customSubTopics: [
        { id: "st_pending", topicId: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist", number: 1, title: "Pending", hindiTitle: "Pending", questions: [], syncStatus: "pending" },
        { id: "st_user_added", topicId: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist", number: 2, title: "User Added", hindiTitle: "User Added", questions: [], isUserAdded: true },
        { id: "st_cached", topicId: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist", number: 4, title: "Edited Pending Title", hindiTitle: "Edited Pending Title", questions: [], syncStatus: "pending" },
        { id: "st_stale_synced", topicId: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist", number: 3, title: "Stale", hindiTitle: "Stale", questions: [], isUserAdded: false, syncStatus: "synced" },
      ],
      cloudCacheQuestions: store.customQuestions,
      customQuestions: [],
    });

    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(false);
    vi.spyOn(indexedDbCache, "getCachedCurriculum").mockResolvedValue({
      subjects: store.customSubjects || [],
      chapters: store.customChapters || [],
      topics: store.customTopics || [],
      subTopics: [
        { id: "st_cached", topicId: "top_chauhan", chapterId: "ch_raj", subjectId: "sub_hist", number: 1, title: "Stale Cached Title", hindiTitle: "Stale Cached Title", questions: [], isUserAdded: false, syncStatus: "synced" },
      ],
      questions: store.customQuestions,
      cachedAt: Date.now(),
    });
    vi.spyOn(indexedDbV5, "getAllRecords").mockResolvedValue([]);

    const hydrated = await hydrateUserQuestionsStoreFromIndexedDB();
    const ids = (hydrated.customSubTopics || []).map((s) => s.id);
    expect(ids).toContain("st_cached");
    expect(ids).toContain("st_pending");
    expect(ids).toContain("st_user_added");
    expect(ids).not.toContain("st_stale_synced");
    expect(hydrated.customSubTopics?.find((s) => s.id === "st_cached")?.title).toBe("Edited Pending Title");
  });
});
