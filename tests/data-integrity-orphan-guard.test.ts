import { describe, it, expect } from "vitest";
import { resolveCanonicalForeignKeys } from "../src/utils/dataIntegrityEngine";
import { getCombinedChapters } from "../src/utils/questionsStorage";
import type { Chapter, Question, Subject, Topic, UserQuestionsStore } from "../src/types";

describe("Data Integrity & Foreign Key Guard", () => {
  const subjects: Subject[] = [
    { id: "sub_geo", name: "Geography", hindiName: "भूगोल", order: 1 },
    { id: "sub_polity", name: "Polity", hindiName: "राजव्यवस्था", order: 2 },
  ];

  const topics: Topic[] = [
    { id: "top_geo_1", chapterId: "ch_geo_1", subjectId: "sub_geo", title: "Physical Regions", hindiTitle: "भौतिक प्रदेश", number: 1, questions: [] },
  ];

  const chapters: Chapter[] = [
    { id: "ch_geo_1", subjectId: "sub_geo", title: "Physical Regions", hindiTitle: "भौतिक प्रदेश", number: 1, topics },
  ];

  it("preserves explicit non-legacy topicId when topic metadata is not yet in local topicMap", () => {
    const questions: Question[] = [
      {
        id: "q_new_1",
        text: "Who is the constitutional head of state?",
        options: ["Governor", "CM", "Speaker", "CJ"],
        correctIndex: 0,
        explanation: "",
        subjectId: "sub_polity",
        chapterId: "ch_polity_new",
        topicId: "custom-topic-new-999",
      },
    ];

    const { reconciledQuestions, resolvedOrphans } = resolveCanonicalForeignKeys(questions, subjects, chapters, topics);
    expect(resolvedOrphans).toHaveLength(0);
    expect(reconciledQuestions[0].subjectId).toBe("sub_polity");
    expect(reconciledQuestions[0].chapterId).toBe("ch_polity_new");
    expect(reconciledQuestions[0].topicId).toBe("custom-topic-new-999");
  });

  it("never moves a question with a valid registered subjectId into another subject when chapters are missing", () => {
    const questions: Question[] = [
      {
        id: "q_polity_empty_topic",
        text: "Article 356 relates to?",
        options: ["A", "B", "C", "D"],
        correctIndex: 0,
        explanation: "",
        subjectId: "sub_polity",
        chapterId: "",
        topicId: "",
      },
    ];

    const { reconciledQuestions } = resolveCanonicalForeignKeys(questions, subjects, chapters, topics);
    expect(reconciledQuestions[0].subjectId).toBe("sub_polity");
    expect(reconciledQuestions[0].topicId).toBe("");
  });

  it("getCombinedChapters does not attach unmapped new-topic questions to wrong chapters", () => {
    const store: UserQuestionsStore = {
      customSubjects: subjects,
      customChapters: [
        { id: "ch_geo_1", subjectId: "sub_geo", title: "Physical Regions", hindiTitle: "भौतिक प्रदेश", number: 1, topics: [] },
      ],
      customTopics: [
        { id: "top_geo_1", chapterId: "ch_geo_1", subjectId: "sub_geo", title: "Physical Regions", hindiTitle: "भौतिक प्रदेश", number: 1, questions: [] },
      ],
      customQuestions: [
        {
          id: "q_unmapped_polity",
          text: "Question for newly created polity topic",
          options: ["A", "B", "C", "D"],
          correctIndex: 0,
          explanation: "",
          subjectId: "sub_polity",
          chapterId: "ch_polity_new",
          topicId: "custom-topic-new-999",
        },
      ],
      editedQuestions: {},
      bookmarkedQuestionIds: [],
      wrongQuestionIds: [],
    };

    const combined = getCombinedChapters(store);
    const geoCh = combined.find((c) => c.id === "ch_geo_1");
    const geoTop = geoCh?.topics?.find((t) => t.id === "top_geo_1");
    expect(geoTop?.questions?.some((q) => q.id === "q_unmapped_polity")).toBe(false);
  });
});
