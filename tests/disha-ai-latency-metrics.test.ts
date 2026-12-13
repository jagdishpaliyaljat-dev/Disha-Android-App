import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

const trackerSrc = read("src/utils/aiUsageTracker.ts");
const gatewaySrc = read("supabase/functions/ai-gateway/index.ts");
const providerSrc = read("src/utils/aiProviderService.ts");
const dashboardSrc = read("src/components/admin/DishaAIDashboard.tsx");

describe("Disha AI latency metrics honesty", () => {
  it("never fabricates the old hardcoded 850ms latency", () => {
    expect(trackerSrc).not.toContain("|| 850");
    expect(trackerSrc).toContain('typeof record.latencyMs === "number" ? record.latencyMs : null');
  });

  it("averages latency over measured rows only", () => {
    expect(trackerSrc).toContain("measuredLatencyCount++");
    expect(trackerSrc).toContain("totalLatency / measuredLatencyCount");
  });

  it("persists first-token time and attempt count through the tracker", () => {
    expect(trackerSrc).toContain("first_token_ms: newLog.firstTokenMs ?? null");
    expect(trackerSrc).toContain("attempts: newLog.attempts ?? null");
    expect(trackerSrc).toContain('typeof r.first_token_ms === "number" ? r.first_token_ms : null');
    expect(trackerSrc).toContain('l.latencyMs ?? ""');
  });

  it("gateway records first_token_ms and attempts server-side", () => {
    expect(gatewaySrc).toContain("first_token_ms: params.firstTokenMs ?? null");
    expect(gatewaySrc).toContain("attempts: params.attempts ?? 1");
    expect(gatewaySrc).toContain("firstTokenMs,");
    expect(gatewaySrc).toContain("attempts: launchedCount");
    expect(gatewaySrc).toContain("attempts: nonStreamAttempts");
  });

  it("client propagates gateway first-token metadata to telemetry callers", () => {
    expect(providerSrc).toContain("firstTokenMs: typeof evt.firstTokenMs");
    expect(providerSrc).toContain("firstTokenMs: typeof proxyData?.firstTokenMs");
    const tutorSrc = read("src/utils/aiTutorService.ts");
    expect(tutorSrc).toContain("firstTokenMs: resolvedMeta.firstTokenMs ?? null");
  });

  it("dashboard shows first/total speed and an honest dash for unmeasured rows", () => {
    expect(dashboardSrc).toContain("Speed (first / total)");
    expect(dashboardSrc).toContain("log.firstTokenMs");
    expect(dashboardSrc).toContain("log.latencyMs == null");
  });

  it("tutor prompt keeps only the last 2 history turns, capped per message", () => {
    const tutorSrc = read("src/utils/aiTutorService.ts");
    expect(tutorSrc).toContain('chatHistory.slice(-2)');
    expect(tutorSrc).toContain('String(m.content || "").slice(0, 500)');
    // The 180-260 word answer policy is unchanged.
    expect(tutorSrc).toContain("180-260 शब्दों के भीतर");
  });

  it("import and analyzer callers measure real elapsed latency", () => {
    expect(read("src/components/AIImportModal.tsx")).toContain(
      "latencyMs: Date.now() - aiImportStartTime"
    );
    expect(read("src/components/analyzer/ExamPaperAnalyzerModal.tsx")).toContain(
      "latencyMs: Date.now() - extractionStartTime"
    );
  });
});
