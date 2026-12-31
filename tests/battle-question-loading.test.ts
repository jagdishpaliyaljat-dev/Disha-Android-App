import { describe, it, expect, vi, beforeEach } from "vitest";
import { supabase } from "../src/lib/supabase";
import * as r2Loader from "../src/utils/r2CurriculumLoader";
import {
  clearBattleCatalogCache,
  fetchBattleQuestionsAsync,
  loadBattleCurriculumCatalog,
  searchBattleQuestionsAsync,
} from "../src/utils/battleQuestionLoader";
import {
  getBattleQuestions,
  resolveCleanCategoryName,
} from "../src/utils/realtimeBattleService";
import { createScheduledBattle, updateScheduledBattle } from "../src/utils/scheduledBattleService";

function createQueryBuilder(result: { data?: any; count?: number | null; error?: any }) {
  const calls: Array<{ method: string; args: any[] }> = [];
  const builder: any = {
    calls,
    select: (...args: any[]) => {
      calls.push({ method: "select", args });
      return builder;
    },
    eq: (...args: any[]) => {
      calls.push({ method: "eq", args });
      return builder;
    },
    is: (...args: any[]) => {
      calls.push({ method: "is", args });
      return builder;
    },
    in: (...args: any[]) => {
      calls.push({ method: "in", args });
      return builder;
    },
    ilike: (...args: any[]) => {
      calls.push({ method: "ilike", args });
      return builder;
    },
    order: (...args: any[]) => {
      calls.push({ method: "order", args });
      return builder;
    },
    range: (...args: any[]) => {
      calls.push({ method: "range", args });
      return Promise.resolve(result);
    },
    then: (resolve: any, reject: any) => Promise.resolve(result).then(resolve, reject),
  };
  return builder;
}

describe("Async Battle Question Loading & Strict No-Fallback Guards", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearBattleCatalogCache();
  });

  it("resolveCleanCategoryName supports snake_case subject_id", () => {
    expect(resolveCleanCategoryName({ subjectTitle: "राजस्थान इतिहास", subject_id: "subj-1" })).toBe(
      "राजस्थान इतिहास"
    );
    expect(resolveCleanCategoryName({ subject_id: "history" })).toBe("history");
  });

  it("loadBattleCurriculumCatalog rolls up manifest topicCounts into chapter & subject counts", async () => {
    vi.spyOn(r2Loader, "isR2CurriculumEnabled").mockReturnValue(true);
    vi.spyOn(r2Loader, "fetchR2ManifestCached").mockResolvedValue({
      version: 1,
      generatedAt: "2026-12-31T00:00:00Z",
      totalQuestions: 45,
      curriculumHash: "abc",
      topicHashes: {},
      topicCounts: { t1: 15, t2: 30 },
    });
    vi.spyOn(r2Loader, "fetchR2Curriculum").mockResolvedValue({
      subjects: [{ id: "s1", name: "History", hindi_name: "राजस्थान इतिहास" }],
      chapters: [{ id: "c1", subject_id: "s1", name: "Ancient", hindi_name: "प्राचीन सभ्यता" }],
      topics: [
        { id: "t1", chapter_id: "c1", subject_id: "s1", name: "Kalibanga", hindi_name: "कालीबंगा" },
        { id: "t2", chapter_id: "c1", subject_id: "s1", name: "Ahar", hindi_name: "आहड़" },
      ],
      subtopics: [],
    });

    const cat = await loadBattleCurriculumCatalog({ preferDirectCloud: false, forceRefresh: true });
    expect(cat.source).toBe("r2");
    expect(cat.subjects[0].count).toBe(45);
    expect(cat.chapters[0].count).toBe(45);
    expect(cat.topics.find((t) => t.id === "t1")?.count).toBe(15);
    expect(cat.topics.find((t) => t.id === "t2")?.count).toBe(30);
  });

  it("fetchBattleQuestionsAsync rejects missing topicId/chapterId/subjectId without fallback", async () => {
    vi.spyOn(r2Loader, "isR2CurriculumEnabled").mockReturnValue(true);
    vi.spyOn(r2Loader, "fetchR2ManifestCached").mockResolvedValue(null);
    vi.spyOn(r2Loader, "fetchR2Curriculum").mockResolvedValue({
      subjects: [],
      chapters: [],
      topics: [],
      subtopics: [],
    });

    const noTopic = await fetchBattleQuestionsAsync({
      questionSource: "topic",
      count: 10,
      allowFallback: false,
    });
    expect(noTopic.questions).toHaveLength(0);
    expect(noTopic.error).toBeTruthy();

    const noChapter = await fetchBattleQuestionsAsync({
      questionSource: "chapter",
      count: 10,
      allowFallback: false,
    });
    expect(noChapter.questions).toHaveLength(0);
    expect(noChapter.error).toBeTruthy();

    const noSubject = await fetchBattleQuestionsAsync({
      questionSource: "subject",
      count: 10,
      allowFallback: false,
    });
    expect(noSubject.questions).toHaveLength(0);
    expect(noSubject.error).toBeTruthy();
  });

  it("fetchBattleQuestionsAsync loads real topic questions and warns instead of mixing fallback when fewer exist", async () => {
    vi.spyOn(r2Loader, "isR2CurriculumEnabled").mockReturnValue(false);
    const builders: any[] = [];

    vi.spyOn(supabase, "from").mockImplementation(((table: string) => {
      if (table === "subjects") {
        const b = createQueryBuilder({ data: [{ id: "s1", name: "History", hindi_name: "राजस्थान इतिहास" }], error: null });
        builders.push(b);
        return b;
      }
      if (table === "chapters") {
        const b = createQueryBuilder({ data: [{ id: "c1", subject_id: "s1", name: "Ch 1", hindi_name: "अध्याय 1" }], error: null });
        builders.push(b);
        return b;
      }
      if (table === "topics") {
        const b = createQueryBuilder({ data: [{ id: "t1", chapter_id: "c1", subject_id: "s1", name: "Top 1", hindi_name: "टॉपिक 1" }], error: null });
        builders.push(b);
        return b;
      }
      // First questions call is head count, second is data range
      const qCallIndex = builders.filter((b) => b.calls.some((c: any) => c.method === "eq" && c.args[0] === "topic_id")).length;
      const b = createQueryBuilder(
        qCallIndex === 0
          ? { count: 2, data: null, error: null }
          : {
              data: [
                {
                  id: "db-q-1",
                  subject_id: "s1",
                  chapter_id: "c1",
                  topic_id: "t1",
                  question: "कालीबंगा किस नदी के किनारे स्थित है?",
                  options: ["घग्घर", "लूनी", "बनास", "चंबल"],
                  correct_answer: 0,
                  explanation: "घग्घर नदी",
                },
                {
                  id: "db-q-2",
                  subject_id: "s1",
                  chapter_id: "c1",
                  topic_id: "t1",
                  question: "आहड़ सभ्यता किस जिले में है?",
                  options: ["उदयपुर", "जयपुर", "कोटा", "सीकर"],
                  correct_answer: 0,
                  explanation: "उदयपुर जिला",
                },
              ],
              error: null,
            }
      );
      builders.push(b);
      return b;
    }) as any);

    const res = await fetchBattleQuestionsAsync({
      questionSource: "topic",
      selectedTopicId: "t1",
      count: 10,
      preferDirectCloud: true,
      allowFallback: false,
    });

    expect(res.source).toBe("supabase");
    expect(res.questions).toHaveLength(2);
    expect(res.questions.map((q) => q.id).sort()).toEqual(["db-q-1", "db-q-2"]);
    expect(res.warning).toBeTruthy();
    expect(res.error).toBeUndefined();
    // Verify correct answer text survives option shuffling
    const q1 = res.questions.find((q) => q.id === "db-q-1")!;
    expect(q1.options[q1.correctIndex]).toBe("घग्घर");
  });

  it("createScheduledBattle blocks saving when targeted topic has 0 real questions", async () => {
    vi.spyOn(r2Loader, "isR2CurriculumEnabled").mockReturnValue(false);
    const insertSpy = vi.fn();

    vi.spyOn(supabase, "from").mockImplementation(((table: string) => {
      if (table === "scheduled_battles") {
        return { insert: insertSpy };
      }
      if (table === "subjects") return createQueryBuilder({ data: [], error: null });
      if (table === "chapters") return createQueryBuilder({ data: [], error: null });
      if (table === "topics") return createQueryBuilder({ data: [], error: null });
      return createQueryBuilder({ count: 0, data: [], error: null });
    }) as any);

    const res = await createScheduledBattle({
      title: "Empty Topic Battle",
      questionSource: "topic",
      topicId: "empty-topic-1",
      questionCount: 10,
      timePerQuestionSec: 10,
      scheduledAt: new Date(Date.now() + 600_000).toISOString(),
    });

    expect(res.success).toBe(false);
    expect(res.error).toBeTruthy();
    expect(insertSpy).not.toHaveBeenCalled();
  });

  it("searchBattleQuestionsAsync passes subject/chapter/topic & ilike filters with pagination", async () => {
    vi.spyOn(r2Loader, "isR2CurriculumEnabled").mockReturnValue(false);
    let capturedCalls: Array<{ method: string; args: any[] }> = [];

    vi.spyOn(supabase, "from").mockImplementation(((table: string) => {
      if (table === "subjects") return createQueryBuilder({ data: [{ id: "s1", hindi_name: "इतिहास" }], error: null });
      if (table === "chapters") return createQueryBuilder({ data: [], error: null });
      if (table === "topics") return createQueryBuilder({ data: [], error: null });
      const b = createQueryBuilder({
        count: 60,
        data: [
          {
            id: "q10",
            subject_id: "s1",
            question: "हल्दीघाटी का युद्ध कब हुआ?",
            options: ["1576", "1527", "1544", "1582"],
            correct_answer: 0,
          },
        ],
        error: null,
      });
      capturedCalls = b.calls;
      return b;
    }) as any);

    const res = await searchBattleQuestionsAsync({
      topicId: "top-haldighati",
      search: "हल्दीघाटी",
      limit: 30,
      offset: 0,
      preferDirectCloud: true,
    });

    expect(res.totalCount).toBe(60);
    expect(res.hasMore).toBe(true);
    expect(res.questions[0].id).toBe("q10");
    expect(capturedCalls.some((c) => c.method === "eq" && c.args[0] === "topic_id" && c.args[1] === "top-haldighati")).toBe(true);
    expect(capturedCalls.some((c) => c.method === "eq" && c.args[0] === "approval_status" && c.args[1] === "published")).toBe(true);
    expect(capturedCalls.some((c) => c.method === "ilike" && c.args[0] === "question")).toBe(true);
  });

  it("getBattleQuestions honors allowFallback: false and returns [] instead of hardcoded questions", () => {
    expect(
      getBattleQuestions({
        questionSource: "topic",
        selectedTopicId: "non-existent-topic-id-xyz",
        count: 10,
        allowFallback: false,
      })
    ).toEqual([]);
    expect(
      getBattleQuestions({
        questionSource: "topic",
        selectedTopicId: "",
        count: 10,
        allowFallback: false,
      })
    ).toEqual([]);
    expect(
      getBattleQuestions({
        questionSource: "curated",
        category: "economy",
        count: 10,
        allowFallback: false,
      })
    ).toEqual([]);
  });

  it("fetchBattleQuestionsAsync rejects curated unmatched category instead of dropping filter", async () => {
    vi.spyOn(r2Loader, "isR2CurriculumEnabled").mockReturnValue(false);
    vi.spyOn(supabase, "from").mockImplementation(((table: string) => {
      if (table === "subjects") {
        return createQueryBuilder({ data: [{ id: "s1", name: "Physics", hindi_name: "भौतिकी" }], error: null });
      }
      if (table === "chapters") return createQueryBuilder({ data: [], error: null });
      if (table === "topics") return createQueryBuilder({ data: [], error: null });
      throw new Error("Should not query questions without matching subject for category");
    }) as any);

    const res = await fetchBattleQuestionsAsync({
      questionSource: "curated",
      category: "economy",
      count: 10,
      preferDirectCloud: true,
      allowFallback: false,
    });
    expect(res.questions).toHaveLength(0);
    expect(res.error).toContain("economy");
  });

  it("fetchBattleQuestionsAsync deduplicates manual_pick IDs and preserves remote error", async () => {
    vi.spyOn(r2Loader, "isR2CurriculumEnabled").mockReturnValue(false);
    const inCalls: string[][] = [];

    vi.spyOn(supabase, "from").mockImplementation(((table: string) => {
      if (table === "subjects") return createQueryBuilder({ data: [{ id: "s1", hindi_name: "इतिहास" }], error: null });
      if (table === "chapters") return createQueryBuilder({ data: [], error: null });
      if (table === "topics") return createQueryBuilder({ data: [], error: null });
      const b = createQueryBuilder({
        data: [
          { id: "q2", subject_id: "s1", question: "Q2", options: ["A", "B", "C", "D"], correct_answer: 1, level: "hard" },
          { id: "q1", subject_id: "s1", question: "Q1", options: ["A", "B", "C", "D"], correct_answer: 0, level: "easy" },
        ],
        error: null,
      });
      const origIn = b.in;
      b.in = (...args: any[]) => {
        inCalls.push(args[1]);
        return origIn(...args);
      };
      return b;
    }) as any);

    const okRes = await fetchBattleQuestionsAsync({
      questionSource: "manual_pick",
      selectedQuestionIds: ["q1", "q2", "q1"],
      count: 10,
      preferDirectCloud: true,
      allowFallback: false,
    });
    expect(inCalls[0]).toEqual(["q1", "q2"]);
    expect(okRes.questions.map((q) => q.id)).toEqual(["q1", "q2"]);
    expect(okRes.questions[0].difficulty).toBe("easy");
    expect(okRes.questions[1].difficulty).toBe("hard");
    expect(okRes.warning).toBeUndefined();

    // Error case
    vi.spyOn(supabase, "from").mockImplementation(((table: string) => {
      if (table === "subjects") return createQueryBuilder({ data: [], error: null });
      if (table === "chapters") return createQueryBuilder({ data: [], error: null });
      if (table === "topics") return createQueryBuilder({ data: [], error: null });
      return createQueryBuilder({ data: null, error: { message: "RLS denied" } });
    }) as any);

    const errRes = await fetchBattleQuestionsAsync({
      questionSource: "manual_pick",
      selectedQuestionIds: ["q1"],
      count: 5,
      preferDirectCloud: true,
      allowFallback: false,
    });
    expect(errRes.questions).toHaveLength(0);
    expect(errRes.error).toBe("RLS denied");
  });

  it("searchBattleQuestionsAsync returns nextOffset based on raw DB rows and escapes wildcards", async () => {
    vi.spyOn(r2Loader, "isR2CurriculumEnabled").mockReturnValue(false);
    let capturedIlike = "";

    vi.spyOn(supabase, "from").mockImplementation(((table: string) => {
      if (table === "subjects") return createQueryBuilder({ data: [], error: null });
      if (table === "chapters") return createQueryBuilder({ data: [], error: null });
      if (table === "topics") return createQueryBuilder({ data: [], error: null });
      const b = createQueryBuilder({
        count: 50,
        data: [
          { id: "valid-1", question: "100%_test", options: ["A", "B"], correct_answer: 0 },
          { id: "invalid-1", question: "", options: ["A", "B"], correct_answer: 0 },
        ],
        error: null,
      });
      const origIlike = b.ilike;
      b.ilike = (col: string, pat: string) => {
        capturedIlike = pat;
        return origIlike(col, pat);
      };
      return b;
    }) as any);

    const res = await searchBattleQuestionsAsync({
      search: "100%_\\x",
      limit: 30,
      offset: 0,
      preferDirectCloud: true,
    });
    expect(capturedIlike).toBe("%100\\%\\_\\\\x%");
    expect(res.questions).toHaveLength(1);
    expect(res.nextOffset).toBe(2);
    expect(res.hasMore).toBe(true);
  });

  it("updateScheduledBattle rejects empty questions, clamps coins, and catches 0-row RLS updates", async () => {
    const emptyRes = await updateScheduledBattle("b-1", { questions: [] });
    expect(emptyRes.success).toBe(false);
    expect(emptyRes.error).toBeTruthy();

    let capturedPatch: any = null;
    vi.spyOn(supabase, "from").mockImplementation((() => ({
      update: (patch: any) => {
        capturedPatch = patch;
        return {
          eq: () => ({
            select: async () => ({ data: [], error: null }),
          }),
        };
      },
    })) as any);

    const zeroRowRes = await updateScheduledBattle("b-1", {
      rewardCoinsTop1: 99999,
      rewardCoinsTop3: 99999,
      rewardCoinsParticipation: 99999,
    });
    expect(capturedPatch.reward_coins_top1).toBe(5000);
    expect(capturedPatch.reward_coins_top3).toBe(2000);
    expect(capturedPatch.reward_coins_participation).toBe(500);
    expect(zeroRowRes.success).toBe(false);
    expect(zeroRowRes.error).toBeTruthy();
  });
});
