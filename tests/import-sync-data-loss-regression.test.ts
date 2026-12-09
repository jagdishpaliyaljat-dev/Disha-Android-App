// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { supabase } from "../src/lib/supabase";
import {
  upsertQuestionsToSupabase,
  syncCurriculumAuthoritative,
} from "../src/utils/supabaseSyncService";
import { commitQuestions } from "../src/lib/mcqImport/commit";
import {
  loadUserQuestionsStore,
  saveUserQuestionsStore,
} from "../src/utils/questionsStorage";
import { saveUserProfile } from "../src/utils/userProfileStorage";
import {
  idbClear,
  idbGetAll,
  idbPut,
  openLocalDatabase,
  STORES,
} from "../src/utils/localDatabaseEngine";
import type { Question, Subject, Chapter, Topic } from "../src/types";

describe("Import & Sync Data Loss Prevention Regressions", () => {
  const originalFrom = supabase.from;

  beforeEach(async () => {
    localStorage.clear();
    await openLocalDatabase();
    await idbClear(STORES.SUBJECTS);
    await idbClear(STORES.CHAPTERS);
    await idbClear(STORES.TOPICS);
    await idbClear(STORES.MCQS);
    await idbClear(STORES.CURRICULUM_METADATA);

    saveUserProfile({
      id: "admin_reg_user",
      name: "Admin User",
      email: "jagdishpaliyaljat@gmail.com",
      role: "admin",
      isAdmin: true,
      hasFullAccess: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      targetExam: "RAS",
      dailyGoal: 50,
      streak: 1,
      lastActiveDate: new Date().toISOString(),
      bookmarkedQuestions: [],
      attemptedQuestions: {},
      isGuest: false,
    });
  });

  afterEach(() => {
    supabase.from = originalFrom;
    vi.restoreAllMocks();
  });

  it("deduplicates duplicate question IDs before Supabase upsert so PostgreSQL 21000 cannot happen", async () => {
    const upsertedBatches: any[][] = [];
    // @ts-ignore
    supabase.from = (table: string) => {
      if (table === "questions") {
        return {
          upsert: (rows: any[]) => {
            upsertedBatches.push(rows);
            return Promise.resolve({ error: null });
          },
        } as any;
      }
      return originalFrom.call(supabase, table);
    };

    const q1: Question = {
      id: "usr-q-top_1-dup123",
      subjectId: "subj-1",
      chapterId: "custom-ch-1",
      topicId: "custom-topic-1",
      text: "Same question text",
      options: ["A", "B", "C", "D"],
      correctIndex: 0,
      explanation: "E1",
      isUserAdded: true,
    };
    const q1Dup: Question = {
      ...q1,
      explanation: "E1 updated",
    };

    const res = await upsertQuestionsToSupabase([q1, q1Dup]);
    expect(res.success).toBe(true);
    expect(res.cloudSynced).toBe(true);
    expect(res.count).toBe(1);
    expect(upsertedBatches.length).toBe(1);
    expect(upsertedBatches[0]).toHaveLength(1);
    expect(upsertedBatches[0][0].explanation).toBe("E1 updated");
  });

  it("auto-recovers from FK 23503 by syncing local parent subject/chapter/topic and retrying", async () => {
    const subj: Subject = {
      id: "subj-local-1",
      name: "Local Subj",
      hindiName: "स्थानीय विषय",
      order: 1,
      isUserAdded: true,
    };
    const chap: Chapter = {
      id: "custom-ch-local-1",
      subjectId: "subj-local-1",
      number: 1,
      title: "Local Chap",
      hindiTitle: "स्थानीय अध्याय",
      topics: [],
      isUserAdded: true,
    };
    const top: Topic = {
      id: "custom-topic-local-1",
      chapterId: "custom-ch-local-1",
      subjectId: "subj-local-1",
      number: 1,
      title: "Local Topic",
      hindiTitle: "स्थानीय टॉपिक",
      questions: [],
      isUserAdded: true,
    };

    const baseStore = loadUserQuestionsStore();
    saveUserQuestionsStore({
      ...baseStore,
      customSubjects: [subj],
      customChapters: [chap],
      customTopics: [top],
    });

    const syncedParents = { subjects: 0, chapters: 0, topics: 0 };
    let questionAttempts = 0;

    // @ts-ignore
    supabase.from = (table: string) => {
      if (table === "subjects") {
        return {
          upsert: () => {
            syncedParents.subjects++;
            return Promise.resolve({ error: null });
          },
        } as any;
      }
      if (table === "chapters") {
        return {
          upsert: () => {
            syncedParents.chapters++;
            return Promise.resolve({ error: null });
          },
        } as any;
      }
      if (table === "topics") {
        return {
          upsert: () => {
            syncedParents.topics++;
            return Promise.resolve({ error: null });
          },
        } as any;
      }
      if (table === "questions") {
        return {
          upsert: () => {
            questionAttempts++;
            if (questionAttempts === 1) {
              return Promise.resolve({
                error: {
                  code: "23503",
                  message: 'insert or update on table "questions" violates foreign key constraint "questions_topic_id_fkey"',
                },
              });
            }
            return Promise.resolve({ error: null });
          },
        } as any;
      }
      return originalFrom.call(supabase, table);
    };

    const q: Question = {
      id: "usr-q-custom-topic-local-1-abc",
      subjectId: "subj-local-1",
      chapterId: "custom-ch-local-1",
      topicId: "custom-topic-local-1",
      text: "FK auto recovery test",
      options: ["A", "B", "C", "D"],
      correctIndex: 1,
      explanation: "Recovered",
      isUserAdded: true,
    };

    const res = await upsertQuestionsToSupabase([q]);
    expect(res.success).toBe(true);
    expect(res.cloudSynced).toBe(true);
    expect(questionAttempts).toBe(2);
    expect(syncedParents.subjects).toBeGreaterThanOrEqual(1);
    expect(syncedParents.chapters).toBeGreaterThanOrEqual(1);
    expect(syncedParents.topics).toBeGreaterThanOrEqual(1);
  });

  it("commitQuestions rejects hard database constraint errors instead of reporting false success", async () => {
    // @ts-ignore
    supabase.from = (table: string) => {
      if (table === "questions") {
        return {
          upsert: () =>
            Promise.resolve({
              error: {
                code: "23514",
                message: 'new row for relation "questions" violates check constraint "chk_questions_options_is_array"',
              },
            }),
        } as any;
      }
      return originalFrom.call(supabase, table);
    };

    const q: Question = {
      id: "usr-q-bad-23514",
      subjectId: "subj-1",
      chapterId: "ch-1",
      topicId: "top-1",
      text: "Bad constraint row",
      options: ["A", "B"],
      correctIndex: 0,
      explanation: "",
      isUserAdded: true,
    };

    const res = await commitQuestions([q], "batch_constraint_fail", undefined, { requireCloudSync: true });
    expect(res.success).toBe(false);
    expect(res.errorCode).toBe("23514");
    expect(res.error).toContain("check constraint");
  });

  it("syncCurriculumAuthoritative preserves unsynced local pending questions while refreshing server cloudCacheQuestions", async () => {
    const serverQ = {
      id: "usr-q-server-1",
      question: "Server question",
      options: ["A", "B", "C", "D"],
      correct_answer: 0,
      explanation: "Exp",
      subject_id: "subj-1",
      chapter_id: "ch-1",
      topic_id: "top-1",
      exam: "RAS",
      year: "2024",
      level: "medium",
      created_at: new Date().toISOString(),
    };

    const pendingLocalQ: Question = {
      id: "usr-q-pending-local-1",
      subjectId: "subj-1",
      chapterId: "ch-1",
      topicId: "top-1",
      text: "Pending local question",
      options: ["A", "B", "C", "D"],
      correctIndex: 1,
      explanation: "Pending",
      isUserAdded: true,
      syncStatus: "pending",
    };

    // Put pending question in IDB and in store.cloudCacheQuestions (simulating earlier offline commit)
    await idbPut(STORES.MCQS, pendingLocalQ);
    const baseStore = loadUserQuestionsStore();
    saveUserQuestionsStore({
      ...baseStore,
      cloudCacheQuestions: [pendingLocalQ],
    });

    // Mock Supabase returning only serverQ
    // @ts-ignore
    supabase.from = (table: string) => {
      let data: any[] = [];
      let count: number | null = null;
      if (table === "subjects") {
        data = [{ id: "subj-1", name: "Hist", hindi_name: "इतिहास", order_index: 1 }];
      } else if (table === "chapters") {
        data = [{ id: "ch-1", subject_id: "subj-1", name: "Ch1", hindi_name: "अध्याय 1", order_index: 1 }];
      } else if (table === "topics") {
        data = [{ id: "top-1", chapter_id: "ch-1", subject_id: "subj-1", name: "Top1", hindi_name: "टॉपिक 1", order_index: 1 }];
      } else if (table === "questions") {
        data = [serverQ];
        count = 1;
      }
      const queryResult = Promise.resolve({ data, count, error: null });
      const mockBuilder: any = {
        select: () => mockBuilder,
        is: () => mockBuilder,
        order: () => mockBuilder,
        range: () => mockBuilder,
        limit: () => mockBuilder,
        then: queryResult.then.bind(queryResult),
        catch: queryResult.catch.bind(queryResult),
      };
      return mockBuilder;
    };

    await syncCurriculumAuthoritative({ force: true });

    const afterStore = loadUserQuestionsStore();
    expect(afterStore.cloudCacheQuestions?.some((q) => q.id === "usr-q-server-1")).toBe(true);
    expect(afterStore.customQuestions?.some((q) => q.id === "usr-q-pending-local-1")).toBe(true);

    const idbMcqs = await idbGetAll<Question>(STORES.MCQS);
    expect(idbMcqs.some((q) => q.id === "usr-q-pending-local-1")).toBe(true);
    expect(idbMcqs.some((q) => q.id === "usr-q-server-1")).toBe(true);
  });
});
