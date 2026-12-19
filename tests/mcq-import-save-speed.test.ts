// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { commitQuestions } from "../src/lib/mcqImport/commit";
import * as syncService from "../src/utils/supabaseSyncService";
import * as userProfileStorage from "../src/utils/userProfileStorage";
import * as questionsStorage from "../src/utils/questionsStorage";
import type { Question } from "../src/types";

describe("MCQ Import Save Speed (Option A: Instant Local-First)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(userProfileStorage, "loadUserProfile").mockReturnValue({
      id: "admin-1",
      name: "Admin",
      email: "jagdishpaliyaljat@gmail.com",
      role: "admin",
      isAdmin: true,
    } as any);
    vi.spyOn(userProfileStorage, "isUserAdmin").mockReturnValue(true);
    vi.spyOn(questionsStorage, "loadUserQuestionsStore").mockReturnValue({
      customSubjects: [{ id: "sub_1", name: "History", hindiName: "इतिहास", description: "", icon: "book", color: "#000", order: 1 }],
      customChapters: [{ id: "ch_1", subjectId: "sub_1", number: 1, title: "Ch 1", hindiTitle: "अध्याय 1", topics: [] }],
      customTopics: [{ id: "top_1", chapterId: "ch_1", subjectId: "sub_1", title: "Top 1", hindiTitle: "टॉपिक 1", number: 1, questions: [] }],
      customQuestions: [],
      cloudCacheQuestions: [],
    });
    vi.spyOn(questionsStorage, "mergeQuestionsIntoStore").mockImplementation((qs) => ({
      customSubjects: [],
      customChapters: [],
      customTopics: [],
      customQuestions: [],
      cloudCacheQuestions: qs,
    }));
  });

  it("commitQuestions with requireCloudSync: false returns immediately while cloud upsert runs in background", async () => {
    let resolveUpsert!: (v: any) => void;
    const slowUpsert = new Promise((res) => {
      resolveUpsert = res;
    });
    vi.spyOn(syncService, "upsertQuestionsToSupabase").mockReturnValue(slowUpsert as any);

    const q: Question = {
      id: "q-fast-import-1",
      subjectId: "sub_1",
      chapterId: "ch_1",
      topicId: "top_1",
      text: "Sample fast import question?",
      options: ["A", "B", "C", "D"],
      correctIndex: 0,
      explanation: "Exp",
    };

    const syncedEvents: any[] = [];
    const listener = (e: Event) => syncedEvents.push((e as CustomEvent).detail);
    window.addEventListener("disha2020_import_cloud_synced", listener);

    const res = await commitQuestions([q], "batch_fast_1", undefined, { requireCloudSync: false });

    expect(res.success).toBe(true);
    expect(res.committedCount).toBe(1);
    expect(res.cloudSynced).toBe(false);
    expect(questionsStorage.mergeQuestionsIntoStore).toHaveBeenCalledTimes(1);

    // Resolve background cloud sync
    resolveUpsert({ success: true, count: 1, cloudSynced: true, message: "Synced" });
    await new Promise((r) => setTimeout(r, 20));

    window.removeEventListener("disha2020_import_cloud_synced", listener);
    expect(syncedEvents.length).toBe(1);
    expect(syncedEvents[0].count).toBe(1);
  });
});
