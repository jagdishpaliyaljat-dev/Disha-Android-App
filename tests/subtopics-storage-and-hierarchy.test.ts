// tests/subtopics-storage-and-hierarchy.test.ts
import { describe, it, expect } from "vitest";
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
  applySnapshotPayloadForTest,
} from "../src/utils/questionsStorage";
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
    saveUserQuestionsStore(baseStore());
    const rpscQs = await fetchSubTopicQuestionsOnDemand("st_rpsc");
    expect(rpscQs.map((q) => q.id)).toEqual(["q1"]);

    const emptyQs = await fetchSubTopicQuestionsOnDemand("st_nonexistent");
    expect(emptyQs).toEqual([]);
  });
});
