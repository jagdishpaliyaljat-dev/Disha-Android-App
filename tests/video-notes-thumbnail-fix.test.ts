import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { youtubeThumbCandidates } from "../src/features/aiVideoNotes/lib/format";

const ROOT = path.resolve(__dirname, "..");

describe("AI Video Notes Thumbnail & oEmbed Fix", () => {
  it("youtubeThumbCandidates returns multi-host fallback chain for valid IDs and empty array for invalid IDs", () => {
    expect(youtubeThumbCandidates("6sKfQd5RMWg")).toEqual([
      "https://i.ytimg.com/vi/6sKfQd5RMWg/mqdefault.jpg",
      "https://i.ytimg.com/vi/6sKfQd5RMWg/hqdefault.jpg",
      "https://img.youtube.com/vi/6sKfQd5RMWg/mqdefault.jpg",
      "https://img.youtube.com/vi/6sKfQd5RMWg/default.jpg",
    ]);
    expect(youtubeThumbCandidates("disha_demo01")).toEqual([]);
    expect(youtubeThumbCandidates("")).toEqual([]);
  });

  it("vite.config.ts restricts static-quiz-media-cache to same-origin requests", () => {
    const viteCfg = fs.readFileSync(path.join(ROOT, "vite.config.ts"), "utf8");
    expect(viteCfg).toContain("if (url.origin !== self.location.origin)");
  });

  it("public/_headers allows https://www.youtube.com in connect-src for oEmbed metadata", () => {
    const headers = fs.readFileSync(path.join(ROOT, "public/_headers"), "utf8");
    const cspLine = headers
      .split("\n")
      .find((line) => line.trim().startsWith("Content-Security-Policy:")) || "";
    const connectSrc = cspLine.split(";").find((d) => d.trim().startsWith("connect-src")) || "";
    expect(connectSrc).toContain("https://www.youtube.com");
  });

  it("main.tsx self-heals poisoned ytimg/youtube entries in static-quiz-media-cache", () => {
    const mainSrc = fs.readFileSync(path.join(ROOT, "src/main.tsx"), "utf8");
    expect(mainSrc).toContain('"static-quiz-media-cache"');
    expect(mainSrc).toContain("ytimg\\.com|img\\.youtube\\.com");
    expect(mainSrc).toContain("cache.delete(r)");
  });

  it("AIVideoNotesTab uses YouTubeThumbnailImg with no-referrer, fallback cascade, and eager loading", () => {
    const tabSrc = fs.readFileSync(
      path.join(ROOT, "src/features/aiVideoNotes/components/AIVideoNotesTab.tsx"),
      "utf8"
    );
    expect(tabSrc).toContain("function YouTubeThumbnailImg");
    expect(tabSrc).toContain('referrerPolicy="no-referrer"');
    expect(tabSrc).toContain("onError={() => setIdx((prev) => prev + 1)}");
    const eagerUses = tabSrc.match(/<YouTubeThumbnailImg[\s\S]*?\beager\b/g) || [];
    expect(eagerUses.length).toBeGreaterThanOrEqual(2);
    expect(tabSrc).not.toContain("src={youtubeThumb(");
  });
});
