import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "..");
const gatewaySrc = fs.readFileSync(path.join(ROOT, "supabase/functions/ai-gateway/index.ts"), "utf8");
const providerSrc = fs.readFileSync(path.join(ROOT, "src/utils/aiProviderService.ts"), "utf8");

describe("Disha AI timeout budget (30s error cascade fix)", () => {
  it("tries gemini-flash-lite-latest before the configured model in both provider paths", () => {
    const liteFirstOccurrences = gatewaySrc.match(/"gemini-flash-lite-latest",\s*\n\s*model && !model\.includes\("1\.5"\)/g) || [];
    expect(liteFirstOccurrences.length).toBeGreaterThanOrEqual(2);
  });

  it("keeps failed candidates in cooldown long enough to stop retry cascades and syncs the pool cache", () => {
    expect(gatewaySrc).toContain("let cooldownMs = hasAlternateKey ? 120_000 : 0;");
    expect(gatewaySrc).toContain("const cachedCandidate = cachedKeyPool?.keys?.find((k: any) => k.id === candidate.id);");
    expect(gatewaySrc).toContain("cachedCandidate.cooldown_until");
  });

  it("bounds streaming connect attempts and shares one first-answer budget with the fallback", () => {
    expect(gatewaySrc).toContain("const candidateConnectMs = hasMoreCandidates ? 4_000 : 7_000;");
    expect(gatewaySrc).toContain("const fallbackRemainingMs = 18_000 - (Date.now() - t0);");
    expect(gatewaySrc).toContain("timeoutMs: Math.min(8_000, fallbackRemainingMs),");
  });

  it("bounds the total non-stream pass well under the client 30s idle timeout", () => {
    expect(gatewaySrc).toContain("const nonStreamBudgetMs = jsonMode ? 20_000 : 18_000;");
    expect(gatewaySrc).toContain("const plannedTimeoutMs = hasMoreCandidates ? (jsonMode ? 8_000 : 6_000) : (jsonMode ? 12_000 : 10_000);");
    // The old 12s + 18s-default allocation that landed exactly on 30s is gone.
    expect(gatewaySrc).not.toContain("const timeoutOverride = hasMoreCandidates ? (jsonMode ? 14_000 : 12_000) : undefined;");
  });

  it("caps upstream streams so a stalled stream cannot run forever, while active long answers finish", () => {
    // 2026-12-15: raised from 6s/24s — long Hindi answers legitimately
    // stream for 30-60s and were being truncated mid-sentence at 24s.
    // The client still bounds the whole attempt at ~85s, and the 15s
    // idle cap fails genuinely stalled streams fast.
    expect(gatewaySrc).toContain("const idleMs = options.idleMs ?? 15_000;");
    expect(gatewaySrc).toContain("const maxTotalMs = options.maxTotalMs ?? 90_000;");
    // The heavier flash-latest alias must not burn a third sequential attempt
    // per candidate in either the streaming or the non-streaming Gemini path.
    // Scoped to the chat paths: the separate video_notes action (long-form
    // generation, 240s budget, no 30s client idle cap) legitimately uses
    // flash-latest as a fallback model, so only the pre-video_notes chat
    // section must stay flash-latest-free.
    const chatSrc = gatewaySrc.split('if (action === "video_notes")')[0];
    expect(chatSrc.match(/"gemini-flash-latest",/g) || []).toHaveLength(0);
    expect(gatewaySrc).toContain('if (action === "video_notes")');
  });

  it("hedges streaming on a slow first token instead of waiting out the full connect budget", () => {
    expect(gatewaySrc).toContain("const HEDGE_DELAY_MS = 3_200;");
    expect(gatewaySrc).toContain("if (committedIdx !== idx) return;");
    expect(gatewaySrc).toContain("firstTokenMs = Date.now() - t0;");
    expect(gatewaySrc).toContain("attempts: launchedCount");
  });

  it("preserves the real upstream error in telemetry instead of masking it", () => {
    expect(gatewaySrc).toContain("errorMessage: lastErrorMsg || \"All configured AI keys are currently unavailable or rate-limited.\",");
    expect(gatewaySrc).toContain("lastErrorMsg = String(err?.message || lastErrorMsg);");
    expect(gatewaySrc).toContain("serverTelemetryLogged,");
  });

  it("propagates server-telemetry ownership to the client so failures are not double-logged", () => {
    expect(providerSrc).toContain("if (proxyData?.serverTelemetryLogged)");
    expect(providerSrc).toContain("if (evt.serverTelemetryLogged)");
    expect(providerSrc).toContain("if (streamErrorMeta)");
  });
});
