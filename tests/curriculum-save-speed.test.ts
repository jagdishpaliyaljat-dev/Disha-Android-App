// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useCurriculumManager } from "../src/hooks/useCurriculumManager";
import * as syncService from "../src/utils/supabaseSyncService";
import type { UserQuestionsStore, Chapter, Topic } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function mountHook<T>(useHookFn: () => T): { current: T; unmount: () => void } {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = ReactDOM.createRoot(container);
  const ref: { current: T } = { current: undefined as any };

  function Harness() {
    ref.current = useHookFn();
    return null;
  }

  act(() => {
    root.render(React.createElement(Harness));
  });

  return {
    get current() {
      return ref.current;
    },
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe("Curriculum Save Speed (Optimistic Local-First)", () => {
  const baseStore: UserQuestionsStore = {
    customSubjects: [],
    customChapters: [
      {
        id: "ch-1",
        subjectId: "sub_raj_hist",
        number: 1,
        title: "Chapter 1",
        hindiTitle: "अध्याय 1",
        topics: [],
      },
    ],
    customTopics: [],
    customQuestions: [],
    cloudCacheQuestions: [],
    deletedSubjectIds: [],
    deletedChapterIds: [],
    deletedTopicIds: [],
    editedSubjects: {},
    editedChapters: {},
    editedTopics: {},
  };

  let cleanup: (() => void) | null = null;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (cleanup) {
      cleanup();
      cleanup = null;
    }
  });

  it("handleAddTopic updates store & localStorage immediately without waiting for slow Supabase upsert", async () => {
    let resolveCloud!: (v: { success: boolean; cloudSynced: boolean; message: string }) => void;
    const slowCloudPromise = new Promise<{ success: boolean; cloudSynced: boolean; message: string }>((res) => {
      resolveCloud = res;
    });
    vi.spyOn(syncService, "saveTopicToSupabase").mockReturnValue(slowCloudPromise);

    const setQuestionsStore = vi.fn();
    const saveUserQuestionsStore = vi.fn();
    const addToast = vi.fn();

    const hook = mountHook(() =>
      useCurriculumManager(baseStore, setQuestionsStore, saveUserQuestionsStore, addToast)
    );
    cleanup = hook.unmount;

    const newTopic: Topic = {
      id: "topic-fast-1",
      chapterId: "ch-1",
      subjectId: "sub_raj_hist",
      title: "Fast Topic",
      hindiTitle: "तेज़ टॉपिक",
      number: 1,
      questions: [],
      isUserAdded: true,
    };

    await act(async () => {
      await hook.current.handleAddTopic("ch-1", newTopic);
    });

    // Store and local persistence updated immediately BEFORE cloud promise resolves
    expect(setQuestionsStore).toHaveBeenCalledTimes(1);
    expect(saveUserQuestionsStore).toHaveBeenCalledTimes(1);
    expect(saveUserQuestionsStore.mock.calls[0][1]).toEqual({ skipQuestionBankCacheMirror: true });
    const savedStore = saveUserQuestionsStore.mock.calls[0][0] as UserQuestionsStore;
    expect(savedStore.customTopics.some((t) => t.id === "topic-fast-1")).toBe(true);

    // Resolve background cloud sync cleanly
    await act(async () => {
      resolveCloud({ success: true, cloudSynced: true, message: "Topic saved to Supabase!" });
      await slowCloudPromise;
    });

    expect(addToast).toHaveBeenCalledWith("success", "Backend Sync Success", "Topic saved to Supabase!");
  });

  it("handleAddChapter updates store & localStorage immediately without waiting for slow Supabase upsert", async () => {
    let resolveCloud!: (v: { success: boolean; cloudSynced: boolean; message: string }) => void;
    const slowCloudPromise = new Promise<{ success: boolean; cloudSynced: boolean; message: string }>((res) => {
      resolveCloud = res;
    });
    vi.spyOn(syncService, "saveChapterToSupabase").mockReturnValue(slowCloudPromise);

    const setQuestionsStore = vi.fn();
    const saveUserQuestionsStore = vi.fn();
    const addToast = vi.fn();

    const hook = mountHook(() =>
      useCurriculumManager(baseStore, setQuestionsStore, saveUserQuestionsStore, addToast)
    );
    cleanup = hook.unmount;

    const newChapter: Chapter = {
      id: "ch-fast-2",
      subjectId: "sub_raj_hist",
      number: 2,
      title: "Fast Chapter",
      hindiTitle: "तेज़ अध्याय",
      topics: [],
      isUserAdded: true,
    };

    await act(async () => {
      await hook.current.handleAddChapter(newChapter);
    });

    expect(setQuestionsStore).toHaveBeenCalledTimes(1);
    expect(saveUserQuestionsStore).toHaveBeenCalledTimes(1);
    expect(saveUserQuestionsStore.mock.calls[0][1]).toEqual({ skipQuestionBankCacheMirror: true });
    const savedStore = saveUserQuestionsStore.mock.calls[0][0] as UserQuestionsStore;
    expect(savedStore.customChapters?.some((c) => c.id === "ch-fast-2")).toBe(true);

    await act(async () => {
      resolveCloud({ success: true, cloudSynced: true, message: "Chapter saved to Supabase!" });
      await slowCloudPromise;
    });

    expect(addToast).toHaveBeenCalledWith("success", "Backend Sync Success", "Chapter saved to Supabase!");
  });
});
