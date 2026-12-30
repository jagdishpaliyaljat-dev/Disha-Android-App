import { describe, expect, it, beforeEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { getAIFeedback, setAIFeedback } from "../src/utils/aiFeedbackStorage";

const ROOT = path.resolve(__dirname, "..");

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("UX Polish Batch — 5 Student-First Improvements", () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => {
        store[k] = String(v);
      },
      removeItem: (k: string) => {
        delete store[k];
      },
      clear: () => {
        for (const k of Object.keys(store)) delete store[k];
      },
    });
  });

  describe("1. aiFeedbackStorage (Thumbs Up / Down persistence)", () => {
    it("persists, retrieves, toggles, and isolates feedback across surfaces", () => {
      expect(getAIFeedback("ai_tutor", "msg_1")).toBeNull();
      expect(setAIFeedback("ai_tutor", "msg_1", "up")).toBe("up");
      expect(getAIFeedback("ai_tutor", "msg_1")).toBe("up");
      expect(getAIFeedback("video_notes", "msg_1")).toBeNull();

      expect(setAIFeedback("ai_tutor", "msg_1", "down")).toBe("down");
      expect(getAIFeedback("ai_tutor", "msg_1")).toBe("down");

      expect(setAIFeedback("ai_tutor", "msg_1", null)).toBeNull();
      expect(getAIFeedback("ai_tutor", "msg_1")).toBeNull();
    });

    it("caps persisted entries at 200 items", () => {
      for (let i = 0; i < 215; i += 1) {
        setAIFeedback("ai_tutor", `m_${i}`, i % 2 === 0 ? "up" : "down");
      }
      const raw = localStorage.getItem("disha_ai_answer_feedback_v1");
      expect(raw).toBeTruthy();
      const parsed = JSON.parse(raw!);
      expect(Object.keys(parsed).length).toBeLessThanOrEqual(200);
    });
  });

  describe("2. Seamless Auto-Update after deploy", () => {
    it("recovers from stale lazy-chunk errors with throttled reload in main.tsx", () => {
      const mainSrc = readRepoFile("src/main.tsx");
      expect(mainSrc).toContain("vite:preloadError");
      expect(mainSrc).toContain("disha_preload_reload_ts");
      expect(mainSrc).toContain("30_000");
      expect(mainSrc).toContain("caches.delete");
    });

    it("checks for SW updates hourly and on visibilitychange with Hinglish copy", () => {
      const toastSrc = readRepoFile("src/components/PWAUpdateToast.tsx");
      expect(toastSrc).toContain("r.update()");
      expect(toastSrc).toContain("visibilitychange");
      expect(toastSrc).toContain("Naya Update Ready");
      expect(toastSrc).toContain("Reload karke latest DishaPYQ paao.");
    });
  });

  describe("3. Empty States 1-Tap Actions", () => {
    it("adds 1-tap actions to all 4 empty states in WrongTab.tsx", () => {
      const wrongSrc = readRepoFile("src/components/WrongTab.tsx");
      expect(wrongSrc).toContain("handleStartQuickPractice");
      expect(wrongSrc).toContain('source: "quick"');
      const quickPracticeButtons = wrongSrc.match(/Start 10-Q Practice/g) || [];
      expect(quickPracticeButtons.length).toBeGreaterThanOrEqual(3);
      expect(wrongSrc).toContain("Show All Bookmarks");
      expect(wrongSrc).toContain('setBookmarkTagFilter("all")');
    });

    it("keeps 1-tap Demo and Reset Filters actions in AIVideoNotesTab empty state", () => {
      const videoSrc = readRepoFile("src/features/aiVideoNotes/components/AIVideoNotesTab.tsx");
      expect(videoSrc).toContain("Try Demo Notes");
      expect(videoSrc).toContain("Reset Filters");
    });
  });

  describe("4. Daily Limit Soft Choice (Short Ad + Disha VIP)", () => {
    it("supports secondaryAction in ChatMessage and renders dual Soft Choice in DishaAITutorModal", () => {
      const serviceSrc = readRepoFile("src/utils/aiTutorService.ts");
      expect(serviceSrc).toContain("secondaryAction?:");

      const modalSrc = readRepoFile("src/components/DishaAITutorModal.tsx");
      expect(modalSrc).toContain("buildDailyLimitChoice");
      expect(modalSrc).toContain("Short Ad dekhein (+");
      expect(modalSrc).toContain("Disha VIP (Ad-Free)");
      expect(modalSrc).toContain('action === "watch_ad_reward"');
      expect(modalSrc).toContain("ACTION_WATCH_AD_REWARD");
    });

    it("offers Disha VIP (Ad-Free) alongside Short Ad in AIVideoNotesTab coin wall and wallet", () => {
      const videoSrc = readRepoFile("src/features/aiVideoNotes/components/AIVideoNotesTab.tsx");
      expect(videoSrc).toContain("Short Ad dekhein (+{coinRules.coinsPerRewardedAd})");
      expect(videoSrc).toContain("Disha VIP (Ad-Free)");
      expect(videoSrc).toContain("Disha VIP (Ad-Free Unlimited)");
      expect(videoSrc).toContain("trigger: 'ai_video_notes'");
    });
  });

  describe("5. Hinglish/English tone & AI answer Thumbs Up/Down feedback", () => {
    it("renders ThumbsUp/ThumbsDown controls in DishaAITutorModal and NotesView", () => {
      const modalSrc = readRepoFile("src/components/DishaAITutorModal.tsx");
      expect(modalSrc).toContain("ThumbsUp");
      expect(modalSrc).toContain("ThumbsDown");
      expect(modalSrc).toContain('getAIFeedback("ai_tutor", msg.id)');
      expect(modalSrc).toContain('aria-label="Helpful answer"');
      expect(modalSrc).toContain('aria-label="Needs improvement"');

      const notesSrc = readRepoFile("src/features/aiVideoNotes/components/NotesView.tsx");
      expect(notesSrc).toContain("ThumbsUp");
      expect(notesSrc).toContain("ThumbsDown");
      expect(notesSrc).toContain("getAIFeedback('video_notes', record.id)");
      expect(notesSrc).toContain("क्या ये हैंडमेड नोट्स आपको पसंद आए?");
      expect(notesSrc).toContain("MCQ Practice");
      expect(notesSrc).toContain("PDF / Print");
    });

    it("replaces formal pure-Hindi UI chrome in AIVideoNotesTab and NotesView", () => {
      const videoSrc = readRepoFile("src/features/aiVideoNotes/components/AIVideoNotesTab.tsx");
      const notesSrc = readRepoFile("src/features/aiVideoNotes/components/NotesView.tsx");

      expect(videoSrc).not.toContain("मेरे नोट्स");
      expect(videoSrc).not.toContain("शीर्षक या चैनल से नोट्स खोजें");
      expect(videoSrc).not.toContain("अभी कोई सेव नोट्स नहीं हैं");
      expect(videoSrc).not.toContain("डेमो नोट्स आज़माएँ");
      expect(videoSrc).not.toContain("फ़िल्टर रीसेट करें");
      expect(notesSrc).not.toContain("MCQ अभ्यास करो");
      expect(notesSrc).not.toContain("PDF / प्रिंट");
    });
  });
});
