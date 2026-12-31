import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { __resetR2PublishTriggerForTests } from "../src/utils/r2PublishTrigger";

const ROOT = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Data Safety & Admin-to-Student Delivery Fixes", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    __resetR2PublishTriggerForTests();
  });

  afterEach(() => {
    __resetR2PublishTriggerForTests();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("sync_r2_curriculum.mjs fast-sync uses real Supabase table/column names and preserves prior config sections on error", () => {
    const src = read("scripts/sync_r2_curriculum.mjs");
    expect(src).not.toContain("app_banners?select=");
    expect(src).not.toContain("exam_tag,duration_minutes,total_marks");
    expect(src).toContain("fetchRemoteConfigJson");
    expect(src).toContain("prevConfigJson?.banners");
    expect(src).toContain("prevConfigJson?.broadcastNotifications");
    expect(src).toContain("prevConfigJson?.liveTestsMeta");
    expect(src).toContain("prevConfigFull?.banners");
    expect(src).toContain("prevConfigFull?.liveTestsMeta");
  });

  it("ProfileTab Clear Offline Cache preserves auth session, progress, history, and AI Video Notes", () => {
    const src = read("src/components/ProfileTab.tsx");
    const idx = src.indexOf('aria-label="Clear Offline Cache"');
    expect(idx).toBeGreaterThan(-1);
    const slice = src.slice(idx, idx + 2800);
    expect(slice).toContain("clearQuestionBankCache");
    expect(slice).not.toContain("safeClearLocalStorage()");
    expect(slice).not.toContain("safeClearSessionStorage()");
    expect(slice).not.toContain("clearIndexedDB()");
  });

  it("handleLogout flushes pending writes before signOut and clears real progress/history/buffer keys", () => {
    const src = read("src/hooks/app/useAuthAndRoleSync.ts");
    const idx = src.indexOf("const handleLogout = async () =>");
    expect(idx).toBeGreaterThan(-1);
    const slice = src.slice(idx, idx + 1900);
    expect(slice.indexOf("flushStudentWriteBuffer")).toBeGreaterThan(-1);
    expect(slice.indexOf("flushCompactProgressNow")).toBeGreaterThan(-1);
    expect(slice.indexOf("syncCoordinator.startSyncSession")).toBeGreaterThan(-1);
    expect(slice.indexOf("flushStudentWriteBuffer")).toBeLessThan(slice.indexOf("supabase.auth.signOut()"));
    expect(slice).toContain('"economic_survey_progress_v2"');
    expect(slice).toContain('"economic_survey_study_history_v2"');
    expect(slice).toContain('"disha2020_student_buffer_v1"');
    expect(slice).toContain('"disha2020_student_outbox_v1"');
  });

  it("storage.ts and studentWriteBuffer.ts use safeSetLocalStorageItem instead of raw setItem", () => {
    const storageSrc = read("src/utils/storage.ts");
    expect(storageSrc).toContain("safeSetLocalStorageItem(PROGRESS_STORAGE_KEY, serialized)");
    expect(storageSrc).toContain("safeSetLocalStorageItem(SETTINGS_STORAGE_KEY");
    expect(storageSrc).toContain("safeSetLocalStorageItem(STUDY_HISTORY_STORAGE_KEY");

    const bufSrc = read("src/utils/studentWriteBuffer.ts");
    expect(bufSrc).toContain("safeSetLocalStorageItem(STUDENT_BUFFER_STORAGE_KEY");
    expect(bufSrc).toContain("safeSetLocalStorageItem(STUDENT_OUTBOX_STORAGE_KEY");
    expect(bufSrc).toContain("safeSetLocalStorageItem(storageKey");
  });

  it("questionBankCache tracks R2 topic hashes and syncs manifest changes on student devices", () => {
    const cacheSrc = read("src/utils/questionBankCache.ts");
    expect(cacheSrc).toContain("export async function syncTopicCachesWithManifest");
    expect(cacheSrc).toContain("r2hash:${topicId}");
    expect(cacheSrc).toContain("getCachedTopicR2Hash(topicId)");

    const qsSrc = read("src/utils/questionsStorage.ts");
    expect(qsSrc).toContain("syncTopicCachesWithManifest(r2Manifest.topicHashes)");
  });

  it("Admin write paths wire debounced scheduleR2Publish and lifecycle sync wires userProgressService", () => {
    expect(read("src/utils/supabaseSync/questionWrites.ts")).toContain("scheduleR2Publish");
    expect(read("src/utils/liveTestStorage.ts")).toContain("scheduleR2Publish");
    expect(read("src/utils/pyqStorage.ts")).toContain("scheduleR2Publish");
    expect(read("src/utils/bannerStorage.ts")).toContain("scheduleR2Publish");

    const lifecycleSrc = read("src/hooks/app/useAppLifecycleSync.ts");
    expect(lifecycleSrc).toContain("fetchCompactProgressFromCloud");
    expect(lifecycleSrc).toContain("queueCompactProgressSync");
  });

  it("scheduleR2Publish collapses rapid bursts into a single debounced call", async () => {
    const originalWindow = (globalThis as any).window;
    const originalFetch = globalThis.fetch;
    const mockFetch = vi.fn(async () => ({ ok: true, status: 200 }));
    (globalThis as any).window = {};
    (globalThis as any).fetch = mockFetch;

    vi.resetModules();
    vi.doMock("../src/lib/supabase", () => ({
      isSupabaseConfigured: () => true,
      supabase: {
        auth: {
          getSession: async () => ({ data: { session: { access_token: "tok_123" } } }),
        },
      },
    }));

    try {
      const mod = await import("../src/utils/r2PublishTrigger");
      mod.__resetR2PublishTriggerForTests();
      mod.scheduleR2Publish();
      mod.scheduleR2Publish();
      mod.scheduleR2Publish();
      expect(mockFetch).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(12_500);
      await vi.waitFor(() => {
        expect(mockFetch).toHaveBeenCalledTimes(1);
      });
    } finally {
      (globalThis as any).window = originalWindow;
      (globalThis as any).fetch = originalFetch;
    }
  });
});
