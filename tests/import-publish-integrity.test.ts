import { describe, expect, it } from "vitest";
import {
  validateHierarchyConsistency,
  type HierarchySnapshot,
} from "../src/lib/mcqImport/commit";

// Regression suite for the 2026-12-12 Science incident: questions tagged with
// subject "Science 10th" pointed at topics registered under Current Affairs
// and Rajasthan History, so students could never reach them from Science.

const hierarchy: HierarchySnapshot = {
  chapterSubjectId: new Map([
    ["ch-science-metals", "subj-science"],
    ["ch-science-acids", "subj-science"],
    ["ch-history-ancient", "subj-history"],
    ["ch-current", "subj-current"],
  ]),
  topicParent: new Map([
    ["topic-metals", { chapterId: "ch-science-metals", subjectId: "subj-science" }],
    ["topic-archaeology", { chapterId: "ch-history-ancient", subjectId: "subj-history" }],
    ["topic-current-practice", { chapterId: "ch-current", subjectId: "subj-current" }],
  ]),
};

const q = (overrides: Record<string, unknown>) =>
  ({
    id: "q1",
    text: "प्रश्न?",
    options: ["A", "B", "C", "D"],
    correctIndex: 0,
    explanation: "व्याख्या",
    subjectId: "subj-science",
    chapterId: "ch-science-metals",
    topicId: "topic-metals",
    ...overrides,
  }) as any;

describe("validateHierarchyConsistency", () => {
  it("passes a fully consistent Science question", () => {
    expect(validateHierarchyConsistency([q({})], hierarchy)).toEqual([]);
  });

  it("blocks the exact incident shape: Science subject + History topic", () => {
    const violations = validateHierarchyConsistency(
      [q({ id: "q-orphan-12", chapterId: "ch-history-ancient", topicId: "topic-archaeology" })],
      hierarchy
    );
    expect(violations).toHaveLength(1);
    expect(violations[0].questionId).toBe("q-orphan-12");
    expect(violations[0].reason).toContain("belongs to subject 'subj-history'");
  });

  it("blocks Science subject + Current Affairs salvage topic", () => {
    const violations = validateHierarchyConsistency(
      [q({ id: "q-orphan-85", chapterId: "ch-current", topicId: "topic-current-practice" })],
      hierarchy
    );
    expect(violations).toHaveLength(1);
    expect(violations[0].reason).toContain("belongs to subject 'subj-current'");
  });

  it("blocks a topic attached to the wrong chapter within the same subject", () => {
    const violations = validateHierarchyConsistency(
      [q({ id: "q-wrong-chapter", chapterId: "ch-science-acids", topicId: "topic-metals" })],
      hierarchy
    );
    // Same subject throughout, but the topic belongs to a different chapter.
    expect(violations).toHaveLength(1);
    expect(violations[0].reason).toContain("belongs to chapter");
  });

  it("blocks a chapter of another subject even with a consistent topic", () => {
    const violations = validateHierarchyConsistency(
      [q({ id: "q-wrong-chapter-subject", chapterId: "ch-history-ancient", topicId: "topic-metals" })],
      hierarchy
    );
    expect(violations.length).toBeGreaterThanOrEqual(1);
    expect(violations[0].reason).toContain("belongs to subject");
  });

  it("allows brand-new local parents that are not registered yet", () => {
    const violations = validateHierarchyConsistency(
      [q({ id: "q-new", subjectId: "subj-brand-new", chapterId: "ch-brand-new", topicId: "topic-brand-new" })],
      hierarchy
    );
    expect(violations).toEqual([]);
  });

  it("ignores empty/gen placeholder FKs", () => {
    const violations = validateHierarchyConsistency(
      [q({ id: "q-gen", subjectId: "", chapterId: "gen", topicId: "gen" })],
      hierarchy
    );
    expect(violations).toEqual([]);
  });

  it("collects violations across the whole batch", () => {
    const violations = validateHierarchyConsistency(
      [
        q({ id: "ok-1" }),
        q({ id: "bad-1", chapterId: "ch-current", topicId: "topic-current-practice" }),
        q({ id: "bad-2", chapterId: "ch-history-ancient", topicId: "topic-archaeology" }),
      ],
      hierarchy
    );
    expect(violations.map((v) => v.questionId).sort()).toEqual(["bad-1", "bad-2"]);
  });
});
