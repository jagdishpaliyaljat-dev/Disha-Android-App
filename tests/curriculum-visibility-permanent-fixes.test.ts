import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  getCombinedSubjects,
  getCombinedChapters,
  normalizeR2QuestionRow,
} from "../src/utils/questionsStorage";
import {
  saveQuestionsToCache,
  getCachedQuestionsByTopic,
  setCachedTopicR2Hash,
  syncTopicCachesWithManifest,
} from "../src/utils/questionBankCache";
import {
  clearEmptyTopicCache,
  EMPTY_TOPIC_CACHE_PREFIX,
  EMPTY_SUBTOPIC_CACHE_PREFIX,
  emptyTopicCache,
  markNegativeCache,
  isNegativeCacheFresh,
} from "../src/utils/supabaseSync/curriculumCache";
import type { UserQuestionsStore } from "../src/types";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Curriculum & Questions Visibility Permanent Fixes", () => {
  it("sync_r2_curriculum.mjs tracks curriculum metadata & pyq changes and quarantines orphans instead of aborting", () => {
    const src = read("scripts/sync_r2_curriculum.mjs");
    expect(src).toContain("curriculumCounts");
    expect(src).toContain("maxCurriculumUpdatedAt");
    expect(src).toContain("maxPyqUpdatedAt");
    expect(src).toContain("curriculumUnchanged");
    expect(src).toContain("pyqUnchanged");
    expect(src).toContain("Quarantined");
    expect(src).toContain("chapterToSubject");
    expect(src).toContain("const pageSize = 500;");
  });

  it("all Admin curriculum CRUD and question move/restore/delete mutations trigger R2 publish", () => {
    const cw = read("src/utils/supabaseSync/curriculumWrites.ts");
    const scheduleMatches = cw.match(/scheduleR2Publish\(\)/g) || [];
    // save/delete for subjects, chapters, topics, subtopics = 8 calls
    expect(scheduleMatches.length).toBeGreaterThanOrEqual(8);
    expect(cw).not.toContain('"sub_raj_hist"');

    const qw = read("src/utils/supabaseSync/questionWrites.ts");
    const qwScheduleMatches = qw.match(/scheduleR2Publish\(\)/g) || [];
    // upsert, soft-delete, bulk-soft-delete, restore, bulk-restore, perm-delete, bulk-perm-delete, move = 8 calls
    expect(qwScheduleMatches.length).toBeGreaterThanOrEqual(8);

    const mgr = read("src/hooks/useCurriculumManager.ts");
    expect(mgr).not.toContain('"sub_raj_hist"');
  });

  it("r2PublishTrigger dispatches failure events instead of silently swallowing errors", () => {
    const src = read("src/utils/r2PublishTrigger.ts");
    expect(src).toContain("disha_r2_publish_status");
    expect(src).toContain("console.warn");
  });

  it("questionsStorage allows student Supabase metadata fallback, persists hash after IDB save, and preserves structured fields", () => {
    const qs = read("src/utils/questionsStorage.ts");
    expect(qs).toContain("recheckR2CurriculumIfStale");
    expect(qs).toContain("disha_sb_meta_fallback_ts_v1");
    expect(qs).toContain("if (persistedOk && r2Manifest?.curriculumHash)");
    expect(qs).toContain("bypassLocalCache: true");
    expect(qs).not.toContain(
      "if (isSupabaseConfigured() && isUserAdmin(loadUserProfile()))"
    );

    const normalized = normalizeR2QuestionRow({
      id: "q_match_1",
      question: "Match List-I with List-II",
      options: ["A", "B", "C", "D"],
      correct_answer: 1,
      subject_id: "s1",
      chapter_id: "c1",
      topic_id: "t1",
      question_type: "match_following",
      match_table: { headers: ["List I", "List II"], rows: [{ left: "a", right: "1" }] },
      statements: ["S1", "S2"],
      assertion: "Assertion text",
      reason: "Reason text",
      instruction: "Choose correct option",
      passage: "Passage text",
      sequence_items: ["Item 1", "Item 2"],
      important_fact: "Fact text",
    });
    expect(normalized.questionType).toBe("match_following");
    expect((normalized as any).matchTable?.rows?.length).toBe(1);
    expect((normalized as any).statements).toEqual(["S1", "S2"]);
    expect((normalized as any).assertion).toBe("Assertion text");
    expect((normalized as any).reason).toBe("Reason text");
    expect((normalized as any).instruction).toBe("Choose correct option");
    expect((normalized as any).passage).toBe("Passage text");
    expect((normalized as any).sequenceItems).toEqual(["Item 1", "Item 2"]);
    expect((normalized as any).importantFact).toBe("Fact text");
  });

  it("getCombinedSubjects and getCombinedChapters reflect same-length content/count updates (WeakMap ref check)", () => {
    const baseStore: UserQuestionsStore = {
      customSubjects: [
        { id: "subj_a", name: "History", hindiName: "इतिहास", order: 1, questionCount: 10 },
      ],
      customChapters: [
        { id: "chap_a", subjectId: "subj_a", title: "Ch 1", hindiTitle: "अध्याय 1", number: 1, topics: [], questionCount: 10 },
      ],
      customTopics: [
        { id: "top_a", chapterId: "chap_a", subjectId: "subj_a", title: "Top 1", hindiTitle: "विषय 1", number: 1, questions: [], questionCount: 10 },
      ],
      customSubTopics: [],
      customQuestions: [],
      cloudCacheQuestions: [],
      editedSubjects: {},
      editedChapters: {},
      editedTopics: {},
      editedQuestions: {},
      deletedSubjectIds: [],
      deletedChapterIds: [],
      deletedTopicIds: [],
      deletedQuestionIds: [],
    };

    expect(getCombinedSubjects(baseStore)[0].questionCount).toBe(10);
    expect(getCombinedChapters(baseStore)[0].topics[0].questionCount).toBe(10);

    // Same array lengths, updated questionCount/title (new array references)
    const updatedStore: UserQuestionsStore = {
      ...baseStore,
      customSubjects: [
        { id: "subj_a", name: "History Updated", hindiName: "इतिहास", order: 1, questionCount: 42 },
      ],
      customTopics: [
        { id: "top_a", chapterId: "chap_a", subjectId: "subj_a", title: "Top 1 Updated", hindiTitle: "विषय 1", number: 1, questions: [], questionCount: 42 },
      ],
    };

    expect(getCombinedSubjects(updatedStore)[0].name).toBe("History Updated");
    expect(getCombinedSubjects(updatedStore)[0].questionCount).toBe(42);
    expect(getCombinedChapters(updatedStore)[0].topics[0].title).toBe("Top 1 Updated");
    expect(getCombinedChapters(updatedStore)[0].topics[0].questionCount).toBe(42);
  });

  it("saveQuestionsToCache replace=true drops deleted questions and syncTopicCachesWithManifest purges removed R2 topics", async () => {
    const tid = "top_replace_test";
    await saveQuestionsToCache(
      [
        { id: "q1", text: "Q1?", options: ["A", "B"], correctIndex: 0, explanation: "", topicId: tid, chapterId: "c1", subjectId: "s1" },
        { id: "q2", text: "Q2?", options: ["A", "B"], correctIndex: 0, explanation: "", topicId: tid, chapterId: "c1", subjectId: "s1" },
      ],
      { topicId: tid, source: "sync", replace: true }
    );
    await setCachedTopicR2Hash(tid, "hash_v1");

    // Authoritative replace with q2 deleted
    await saveQuestionsToCache(
      [
        { id: "q1", text: "Q1 updated?", options: ["A", "B"], correctIndex: 0, explanation: "", topicId: tid, chapterId: "c1", subjectId: "s1" },
      ],
      { topicId: tid, source: "sync", replace: true }
    );
    const afterReplace = await getCachedQuestionsByTopic(tid);
    expect(afterReplace?.map((q) => q.id)).toEqual(["q1"]);

    // Topic removed from manifest topicHashes -> must invalidate
    const invalidated = await syncTopicCachesWithManifest({});
    expect(invalidated).toContain(tid);
  });

  it("clearEmptyTopicCache removes persisted localStorage negative cache entries", () => {
    markNegativeCache(emptyTopicCache, EMPTY_TOPIC_CACHE_PREFIX, "t_neg_1");
    expect(isNegativeCacheFresh(emptyTopicCache, EMPTY_TOPIC_CACHE_PREFIX, "t_neg_1")).toBe(true);
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(`${EMPTY_SUBTOPIC_CACHE_PREFIX}st_neg_1`, String(Date.now()));
    }

    clearEmptyTopicCache();
    expect(isNegativeCacheFresh(emptyTopicCache, EMPTY_TOPIC_CACHE_PREFIX, "t_neg_1")).toBe(false);
    if (typeof localStorage !== "undefined") {
      expect(localStorage.getItem(`${EMPTY_TOPIC_CACHE_PREFIX}t_neg_1`)).toBeNull();
      expect(localStorage.getItem(`${EMPTY_SUBTOPIC_CACHE_PREFIX}st_neg_1`)).toBeNull();
    }
  });

  it("main.tsx runs cleanSlate before React mounts, lifecycle sync rechecks R2, and TopicsTab shows Retry button", () => {
    const main = read("src/main.tsx");
    expect(main.indexOf("ensureCleanSlateOnStartup();")).toBeGreaterThan(-1);
    expect(main.indexOf("ensureCleanSlateOnStartup();")).toBeLessThan(
      main.indexOf("ReactDOM.createRoot(")
    );

    const lifecycle = read("src/hooks/app/useAppLifecycleSync.ts");
    expect(lifecycle.match(/recheckR2CurriculumIfStale/g)?.length).toBeGreaterThanOrEqual(2);

    const topicsTab = read("src/components/TopicsTab.tsx");
    expect(topicsTab).toContain("recheckR2CurriculumIfStale({ force: true })");
  });

  it("questionReviewService uses canonical Supabase columns and triggers R2 publish; subtopic caches revalidate; no stale sub_raj_hist fallbacks remain", () => {
    const rev = read("src/utils/questionReviewService.ts");
    expect(rev).not.toContain("text: updated.text");
    expect(rev).not.toContain("difficulty: updated.difficulty");
    expect(rev).not.toContain("exam_name: updated.examName");
    expect(rev).not.toContain("is_pyq: updated.isPYQ");
    expect(rev).not.toContain("exam_name, is_pyq");
    expect(rev).not.toContain("subject_id, text, options");
    expect(rev).toContain("subject_id, subtopic_id, question, options");
    expect(rev).toContain("question: updated.text");
    expect(rev).toContain("level: updated.difficulty");
    expect(rev.match(/scheduleR2Publish\(\)/g)?.length).toBeGreaterThanOrEqual(4);

    expect(read("src/components/AddTopicModal.tsx")).not.toContain('"sub_raj_hist"');
    expect(read("src/components/AddSubTopicModal.tsx")).not.toContain('"sub_raj_hist"');
    expect(read("src/components/AddChapterModal.tsx")).not.toContain('"sub_raj_hist"');
    expect(read("src/components/AIImportModal.tsx")).not.toContain('|| "sub_raj_hist"');
    expect(read("src/utils/dataIntegrityEngine.ts")).not.toContain('|| "sub_raj_hist"');

    const qs = read("src/utils/questionsStorage.ts");
    expect(qs).toContain("refreshSubTopicQuestionsInBackground(subtopicId)");

    const loader = read("src/utils/r2CurriculumLoader.ts");
    expect(loader).toContain("manifest.curriculumHash !== r2CurriculumCache.curriculumHash");

    const syncCoord = read("src/utils/syncCoordinator.ts");
    expect(syncCoord.match(/scheduleR2Publish\(\)/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
