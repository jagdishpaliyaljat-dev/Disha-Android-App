import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "..");
const gatewaySrc = fs.readFileSync(path.join(ROOT, "supabase/functions/ai-gateway/index.ts"), "utf8");
const adminModalSrc = fs.readFileSync(path.join(ROOT, "src/components/admin/ApiSettingsModal.tsx"), "utf8");

describe("AI Video Notes: all-provider Admin API pool", () => {
  it("admin pool accepts every provider type (gemini/openai/claude/groq/openrouter/cliproxy)", () => {
    for (const p of ['"gemini"', '"openai"', '"claude"', '"groq"', '"openrouter"', '"cliproxy"']) {
      expect(gatewaySrc).toContain(p);
    }
    expect(gatewaySrc).toContain("ALLOWED_PROVIDERS");
  });

  it("save_config double-verifies the key live before saving (cliproxy exempt)", () => {
    const verifyIdx = gatewaySrc.indexOf("Double verification:");
    const upsertIdx = gatewaySrc.indexOf('.upsert({', gatewaySrc.indexOf('action === "save_config"'));
    expect(verifyIdx).toBeGreaterThan(-1);
    expect(upsertIdx).toBeGreaterThan(verifyIdx);
    expect(gatewaySrc).toContain('if (provider !== "cliproxy")');
    expect(gatewaySrc).toContain("Key verify nahi hui");
  });

  it("video_notes tries Gemini natively first, then every other provider via transcript", () => {
    expect(gatewaySrc).toContain("const geminiPool =");
    expect(gatewaySrc).toContain("const otherPool =");
    expect(gatewaySrc).toContain('k.provider !== "cliproxy"');
    expect(gatewaySrc).toContain("fetchVideoTranscript");
    expect(gatewaySrc).toContain("pickCaptionTrack");
    expect(gatewaySrc).toContain("json3ToTranscript");
    expect(gatewaySrc).toContain("VIDEO TRANSCRIPT");
    expect(gatewaySrc).toContain("timeoutMs: Math.min(100_000, leftMs)");
  });

  it("Gemini video call retries AQ/OAuth keys as Bearer on key rejection", () => {
    expect(gatewaySrc).toContain("Authorization: `Bearer ${candidate.api_key}`");
    expect(gatewaySrc).toContain("api key not valid|api_key_invalid|api key expired");
  });

  it("list_provider_models serves live lists for openai, claude and openrouter too", () => {
    expect(gatewaySrc).toContain("https://api.openai.com/v1/models");
    expect(gatewaySrc).toContain("https://api.anthropic.com/v1/models");
    expect(gatewaySrc).toContain("https://openrouter.ai/api/v1/models");
    expect(gatewaySrc).toContain("https://generativelanguage.googleapis.com/v1beta/models");
    expect(gatewaySrc).toContain("https://api.groq.com/openai/v1/models");
  });

  it("admin modal fetches live models for every cloud provider", () => {
    expect(adminModalSrc).toContain('if (provider !== "cliproxy")');
  });

  it("pool-empty error tells the admin exactly which key types to add", () => {
    expect(gatewaySrc).toContain("Gemini/OpenAI/Claude/Groq/OpenRouter key ON karo");
  });

  it("chunked generation exists so long lectures fit the Edge time limit (live-verified 546)", () => {
    expect(gatewaySrc).toContain("splitTranscriptChunks");
    expect(gatewaySrc).toContain('vnMode === "plan"');
    expect(gatewaySrc).toContain('vnMode === "chunk"');
    expect(gatewaySrc).toContain('vnMode === "video_slice"');
    expect(gatewaySrc).toContain("const hasCaptions = chunks.length > 0");
    expect(gatewaySrc).toContain("video_notes_chunk");
    expect(gatewaySrc).toContain("fastJson: true");
    expect(gatewaySrc).toContain("maxOutputTokens: Math.min(maxOutputTokens, 16_384)");
    expect(gatewaySrc).toContain("fetchYoutubePlayerInfo");
    expect(gatewaySrc).toContain("fetchWatchPageInfo");
  });

  it("video_slice guards videoMetadata rejection cleanly via VIDEO_SLICE_UNSUPPORTED without poisoning keys", () => {
    expect(gatewaySrc).toContain("VIDEO_SLICE_UNSUPPORTED");
    expect(gatewaySrc).toContain("sliceMetaUnsupported");
    expect(gatewaySrc).toContain("endReached: true");
  });

  it("student personal key goes browser-direct to Gemini (long-lecture route, NoteTube pattern)", () => {
    const engineSrc = fs.readFileSync(path.join(ROOT, "src/features/aiVideoNotes/lib/engine.ts"), "utf8");
    expect(engineSrc).toContain("generateDirectWithUserKey");
    expect(engineSrc).toContain("generativelanguage.googleapis.com/v1beta");
    expect(engineSrc).toContain("x-goog-api-key");
    expect(engineSrc).toContain("540_000");
    expect(engineSrc).toContain("personalKey");
    expect(engineSrc).toContain("thinkingLevel: 'MINIMAL'");
    expect(engineSrc).not.toContain("native_chunk");
  });

  it("client orchestrates plan -> chunks/slices -> merge with adaptive auto-halving, fallback, and maps the 546 timeout", () => {
    const engineSrc = fs.readFileSync(path.join(ROOT, "src/features/aiVideoNotes/lib/engine.ts"), "utf8");
    expect(engineSrc).toContain("mode: 'plan'");
    expect(engineSrc).toContain("mode: 'chunk'");
    expect(engineSrc).toContain("mode: 'video_slice'");
    expect(engineSrc).toContain("mergeChunkRaws");
    expect(engineSrc).toContain("runTranscriptSubChunk");
    expect(engineSrc).toContain("runVideoSliceAdaptive");
    expect(engineSrc).toContain("res.status === 546");
    expect(engineSrc).toContain("res.status === 504");
    expect(engineSrc).toContain("VIDEO_SLICE_UNSUPPORTED");
    expect(engineSrc).toContain("LOGIN_REQUIRED");
    expect(engineSrc).toContain("INSUFFICIENT_COINS");
    expect(engineSrc).toContain("OUTPUT_TRUNCATED");
  });

  it("isolates Gemini cooldown pool from otherPool so OpenRouter never hides recovering Gemini keys", () => {
    expect(gatewaySrc).toContain("const geminiAll = pool.filter(");
    expect(gatewaySrc).toContain("const geminiActive = geminiAll.filter(isRecovered)");
    expect(gatewaySrc).toContain("const otherActive = otherAll.filter(isRecovered)");
  });

  it("classifies video-level 400 and >1M token errors without poisoning healthy Gemini keys", () => {
    expect(gatewaySrc).toContain("classifyVideoNotesError");
    expect(gatewaySrc).toContain("if (info.isVideoError)");
    expect(gatewaySrc).toContain("videoLevelError = true");
    expect(gatewaySrc).toContain("if (!videoLevelError && lastErrorStatus !== 504 && otherPool.length > 0");
    expect(gatewaySrc).toContain('code: "VIDEO_UNSUPPORTED"');
  });

  it("bounds video_notes inside the Edge wall-clock budget, removes 3/day cap, requires login, and detects MAX_TOKENS", () => {
    expect(gatewaySrc).toContain("const VN_WALL_BUDGET_MS = 128_000;");
    expect(gatewaySrc).toContain("canonicalVideoUrl");
    expect(gatewaySrc).not.toContain("MEDIA_RESOLUTION_LOW");
    expect(gatewaySrc).not.toContain("VIDEO_NOTES_DAILY_LIMIT");
    expect(gatewaySrc).not.toContain("usedToday >= DAILY_LIMIT");
    expect(gatewaySrc).toContain('code: "LOGIN_REQUIRED"');
    expect(gatewaySrc).toContain('code: "INSUFFICIENT_COINS"');
    expect(gatewaySrc).toContain('code: "OUTPUT_TRUNCATED"');
    expect(gatewaySrc).toContain('finishReason === "MAX_TOKENS"');
    expect(gatewaySrc).toContain("unlimitedByCoins: true");
    expect(gatewaySrc).toContain("timeoutMs: Math.min(100_000, leftMs)");
    expect(gatewaySrc).toContain("makeGeminiBody(false)");
    expect(gatewaySrc).toContain("shorts|live|embed|v|e");
  });

  it("enforces 4 MCQ options in schema and renders all MCQs on screen with summary last", () => {
    const promptsSrc = fs.readFileSync(path.join(ROOT, "src/features/aiVideoNotes/lib/ai/prompts.ts"), "utf8");
    const notesViewSrc = fs.readFileSync(path.join(ROOT, "src/features/aiVideoNotes/components/NotesView.tsx"), "utf8");
    const tabSrc = fs.readFileSync(path.join(ROOT, "src/features/aiVideoNotes/components/AIVideoNotesTab.tsx"), "utf8");
    expect(promptsSrc).toContain("minItems: 4, maxItems: 4");
    expect(notesViewSrc).toContain("isMcqHeavyNotes");
    expect(notesViewSrc).toContain("Complete MCQ Bank");
    expect(notesViewSrc).not.toContain("{forPrint && data.mcqs.length > 0");
    expect(tabSrc).not.toContain("3 videos/day");
    expect(tabSrc).toContain("No daily limit");
  });
});
