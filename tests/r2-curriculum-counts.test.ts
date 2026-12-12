import { describe, it, expect } from "vitest";
import { resolveR2CurriculumCounts } from "../src/utils/r2CurriculumLoader";

const subjects = [
  { id: "S1", name: "History" },
  { id: "S2", name: "Science 10th" },
];
const chapters = [
  { id: "C1", subject_id: "S1", name: "Ch 1" },
  { id: "C2", subject_id: "S1", name: "Ch 2" },
  { id: "C3", subject_id: "S2", name: "Chem" },
];
const topics = [
  { id: "T1", chapter_id: "C1", subject_id: "S1", name: "T1" },
  { id: "T2", chapter_id: "C1", subject_id: "S1", name: "T2" },
  { id: "T3", chapter_id: "C2", subject_id: "S1", name: "T3" },
  { id: "T4", chapter_id: "C3", subject_id: "S2", name: "T4" },
];
const subtopics = [{ id: "ST1", topic_id: "T1", chapter_id: "C1", subject_id: "S1", name: "ST1" }];

const byId = (rows: any[], id: string) => rows.find((r) => r.id === id);

describe("resolveR2CurriculumCounts", () => {
  it("preserves row question_count at every level, including explicit zeros", () => {
    const out = resolveR2CurriculumCounts({
      subjects: subjects.map((s) => ({ ...s, question_count: s.id === "S1" ? 12 : 0 })),
      chapters: chapters.map((c) => ({ ...c, question_count: c.id === "C1" ? 12 : c.id === "C2" ? 0 : 0 })),
      topics: topics.map((t) => ({ ...t, question_count: t.id === "T1" ? 5 : t.id === "T2" ? 7 : 0 })),
      subtopics: subtopics.map((st) => ({ ...st, question_count: 5 })),
    });

    expect(byId(out.subjects, "S1").questionCount).toBe(12);
    expect(byId(out.subjects, "S2").questionCount).toBe(0);
    expect(byId(out.chapters, "C1").questionCount).toBe(12);
    expect(byId(out.chapters, "C2").questionCount).toBe(0);
    expect(byId(out.topics, "T1").questionCount).toBe(5);
    expect(byId(out.topics, "T3").questionCount).toBe(0);
    expect(byId(out.subtopics, "ST1").questionCount).toBe(5);
  });

  it("derives chapter/subject sums from manifest topicCounts for legacy payloads without row counts", () => {
    const out = resolveR2CurriculumCounts(
      { subjects, chapters, topics, subtopics },
      { topicCounts: { T1: 5, T2: 7, T3: 0, T4: 3 } }
    );

    expect(byId(out.topics, "T1").questionCount).toBe(5);
    expect(byId(out.topics, "T2").questionCount).toBe(7);
    expect(byId(out.topics, "T3").questionCount).toBe(0);
    expect(byId(out.chapters, "C1").questionCount).toBe(12);
    expect(byId(out.chapters, "C2").questionCount).toBe(0);
    expect(byId(out.chapters, "C3").questionCount).toBe(3);
    expect(byId(out.subjects, "S1").questionCount).toBe(12);
    expect(byId(out.subjects, "S2").questionCount).toBe(3);
    // Subtopics have no manifest source — stays unresolved rather than fabricating 0-as-known.
    expect(byId(out.subtopics, "ST1").questionCount).toBeUndefined();
  });

  it("leaves counts undefined (no crash, no fabricated values) when neither rows nor manifest carry counts", () => {
    const out = resolveR2CurriculumCounts({ subjects, chapters, topics, subtopics });

    expect(byId(out.topics, "T1").questionCount).toBeUndefined();
    expect(byId(out.chapters, "C1").questionCount).toBeUndefined();
    expect(byId(out.subjects, "S1").questionCount).toBeUndefined();
    expect(byId(out.subtopics, "ST1").questionCount).toBeUndefined();
  });

  it("accepts camelCase questionCount row fields from older/alternate exports", () => {
    const out = resolveR2CurriculumCounts({
      subjects: subjects.map((s) => ({ ...s, questionCount: 9 })),
      chapters,
      topics: topics.map((t) => ({ ...t, questionCount: t.id === "T1" ? 9 : undefined })),
      subtopics,
    });

    expect(byId(out.subjects, "S1").questionCount).toBe(9);
    expect(byId(out.topics, "T1").questionCount).toBe(9);
    expect(byId(out.chapters, "C1").questionCount).toBe(9);
  });
});
