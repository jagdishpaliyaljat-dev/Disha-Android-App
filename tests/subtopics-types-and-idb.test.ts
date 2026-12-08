import { describe, it, expect, beforeEach } from "vitest";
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
