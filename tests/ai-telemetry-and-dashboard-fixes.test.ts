// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import fs from "fs";
import path from "path";
import { getAIUsageSummary } from "../src/utils/aiUsageTracker";

const ROOT = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("AI Telemetry, Latency & Dashboard Root-Cause Fixes", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("ai-gateway never fabricates firstTokenMs from total latency on non-streaming paths", () => {
    const gatewaySrc = read("supabase/functions/ai-gateway/index.ts");
    expect(gatewaySrc).not.toContain("firstTokenMs: latencyMs");
    expect(gatewaySrc).not.toContain("firstTokenMs: Date.now() - t0");
    // Streaming path must still record true first SSE token arrival.
    expect(gatewaySrc).toContain("firstTokenMs = Date.now() - t0;");
  });

  it("ai-gateway preserves Gemini video_notes errors and attributes real failed provider/model", () => {
    const gatewaySrc = read("supabase/functions/ai-gateway/index.ts");
    expect(gatewaySrc).toContain("let lastErrorProvider =");
    expect(gatewaySrc).toContain("let lastErrorModel =");
    // Must not unconditionally overwrite a real Gemini failure message with the missing-captions string.
    expect(gatewaySrc).not.toMatch(
      /\} else \{\s*lastErrorMsg = "Is video ke captions nahi mile aur Gemini pool se notes nahi ban paye\./
    );
    // Non-stream error telemetry must use the candidate that failed rather than always activePool[0].
    expect(gatewaySrc).toContain("provider: lastErrorProvider || activePool[0]?.provider");
    expect(gatewaySrc).toContain("model: lastErrorModel || activePool[0]?.model");
  });

  it("ai-gateway includes empty-response diagnostics for OpenAI-compatible providers and retries OpenRouter jsonMode without response_format", () => {
    const gatewaySrc = read("supabase/functions/ai-gateway/index.ts");
    expect(gatewaySrc).toContain("finish_reason");
    expect(gatewaySrc).toContain('provider === "openrouter" && jsonMode');
  });

  it("ai-gateway raises streaming hedge delay above 2.5s tail while staying below 4s connect timeout", () => {
    const gatewaySrc = read("supabase/functions/ai-gateway/index.ts");
    const match = gatewaySrc.match(/const HEDGE_DELAY_MS = ([0-9_]+);/);
    expect(match).not.toBeNull();
    const hedgeMs = Number(match![1].replace(/_/g, ""));
    expect(hedgeMs).toBeGreaterThanOrEqual(3000);
    expect(hedgeMs).toBeLessThan(4000);
  });

  it("ai-gateway prefers healthy available keys ahead of recovering keys at equal priority/provider", () => {
    const gatewaySrc = read("supabase/functions/ai-gateway/index.ts");
    expect(gatewaySrc).toContain('const aHealthy = a.status === "available" ? 0 : 1;');
    expect(gatewaySrc).toContain('const bHealthy = b.status === "available" ? 0 : 1;');
    expect(gatewaySrc).toContain("return aHealthy - bHealthy;");
  });

  it("exam_strategy client timeout aligns with server 20s jsonMode failover budget", () => {
    const rxSrc = read("src/services/aiWeaknessPrescriptionService.ts");
    expect(rxSrc).toContain("timeoutMs: 22000");
  });

  it("aiUsageTracker separates chat latency averages from long-form video_notes jobs", () => {
    const trackerSrc = read("src/utils/aiUsageTracker.ts");
    expect(trackerSrc).toContain('"video_notes"');
    expect(trackerSrc).toContain('"video_notes_chunk"');

    const now = new Date().toISOString();
    localStorage.setItem(
      "disha2020_ai_usage_telemetry_v1",
      JSON.stringify([
        {
          id: "t1",
          timestamp: now,
          userId: "u1",
          userName: "A",
          provider: "gemini",
          model: "gemini-flash-lite-latest",
          queryType: "doubt",
          inputMessages: 1,
          outputMessages: 1,
          inputChars: 10,
          outputChars: 50,
          inputTokens: 100,
          outputTokens: 200,
          totalTokens: 300,
          latencyMs: 3000,
          firstTokenMs: 1200,
          attempts: 1,
          status: "success",
          promptSnippet: "q",
          responseSnippet: "a",
          estimatedCostUsd: 0.001,
        },
        {
          id: "t2",
          timestamp: now,
          userId: "u2",
          userName: "B",
          provider: "gemini",
          model: "gemini-flash-latest",
          queryType: "video_notes",
          inputMessages: 1,
          outputMessages: 1,
          inputChars: 50,
          outputChars: 1000,
          inputTokens: 300000,
          outputTokens: 6000,
          totalTokens: 306000,
          latencyMs: 116608,
          firstTokenMs: 116608,
          attempts: 1,
          status: "success",
          promptSnippet: "video_notes:x",
          responseSnippet: "{}",
          estimatedCostUsd: 0.05,
        },
      ])
    );

    const summary = getAIUsageSummary("7days");
    expect(summary.avgLatencyMs).toBe(Math.round((3000 + 116608) / 2));
    expect(summary.avgChatLatencyMs).toBe(3000);
    expect(summary.chatMeasuredCount).toBe(1);
    expect(summary.longJobCount).toBe(1);
    expect(summary.avgLongJobLatencyMs).toBe(116608);
    expect(summary.avgFirstTokenMs).toBe(1200);
  });

  it("DishaAIDashboard formats durations cleanly, uses query-type-aware speed display, includes video_notes breakdown, and avoids mobile clipping", () => {
    const dashboardSrc = read("src/components/admin/DishaAIDashboard.tsx");
    expect(dashboardSrc).toContain("function formatDurationMs(");
    expect(dashboardSrc).toContain('key: "video_notes"');
    expect(dashboardSrc).toContain('key: "video_notes_chunk"');
    expect(dashboardSrc).toContain("summary.avgChatLatencyMs");
    // Handles legacy rows where firstTokenMs === latencyMs as non-streaming
    expect(dashboardSrc).toContain("log.firstTokenMs !== log.latencyMs");
    // Query-type-aware thresholds
    expect(dashboardSrc).toContain("getLatencyToneClass(");
    // Dedicated mobile cards prevent horizontal scroll clipping of Inspect button
    expect(dashboardSrc).toContain("md:hidden");
    expect(dashboardSrc).toContain("hidden md:block");
  });
});
