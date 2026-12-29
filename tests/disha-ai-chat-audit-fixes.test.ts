// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToString } from "react-dom/server";
import { describe, it, expect, beforeEach, vi } from "vitest";
import * as aiProviderService from "../src/utils/aiProviderService";
import {
  askDishaAITutor,
  formatFriendlyAIError,
  loadTutorChatHistory,
  saveTutorChatHistory,
} from "../src/utils/aiTutorService";
import { AIMessageRenderer } from "../src/components/AIMessageRenderer";
import { diagnoseStudentWeaknesses } from "../src/services/aiWeaknessPrescriptionService";

const ROOT = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Disha AI chat audit bug fixes", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("throws streamInterrupted with partialText instead of swallowing mid-stream SSE errors", async () => {
    const encoder = new TextEncoder();
    const sseStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"type":"delta","text":"राजस्थान का इतिहास "}\n\n'));
        controller.enqueue(encoder.encode('data: {"type":"error","error":"Upstream AI stream stalled.","serverTelemetryLogged":true}\n\n'));
        controller.close();
      },
    });
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(sseStream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      await expect(
        aiProviderService.executeAICompletion({
          provider: "gemini",
          apiKey: "__SERVER_PROXY__",
          prompt: "राजस्थान का इतिहास बताओ",
          onChunk: () => {},
        })
      ).rejects.toMatchObject({
        message: "Upstream AI stream stalled.",
        streamInterrupted: true,
        partialText: "राजस्थान का इतिहास ",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not misclassify plain numeric errors containing 1.5 or 2.5 as deprecated models", () => {
    const err = new Error("Upstream busy, retry in 2.5 seconds");
    const res = formatFriendlyAIError(err);
    expect(res.message).not.toContain("AI engine has been refreshed");
    expect(res.message).toContain("retry in 2.5 seconds");

    const modelErr = new Error("gemini-2.5-flash is deprecated");
    expect(formatFriendlyAIError(modelErr).message).toContain("AI engine has been refreshed");
  });

  it("strips stale ai_limit_ cards from persisted chat history", () => {
    saveTutorChatHistory(
      [
        { id: "u1", role: "user", content: "Hello", timestamp: "10:00" },
        { id: "ai_err_1", role: "assistant", content: "err", timestamp: "10:00" },
        { id: "ai_limit_1", role: "assistant", content: "limit reached", timestamp: "10:01" },
        { id: "ai_1", role: "assistant", content: "नमस्ते!", timestamp: "10:01" },
      ],
      "u_audit"
    );
    const loaded = loadTutorChatHistory("u_audit");
    expect(loaded.map((m) => m.id)).toEqual(["u1", "ai_1"]);
  });

  it("renders a single <pre> tag for fenced code blocks without nesting", () => {
    const html = renderToString(
      React.createElement(AIMessageRenderer, {
        content: "```sql\nSELECT 1;\n```",
      })
    );
    const preMatches = html.match(/<pre\b/g) || [];
    expect(preMatches).toHaveLength(1);
    expect(html).toContain("<code");
  });

  it("counts unmapped progressStore entries in diagnoseStudentWeaknesses totals", () => {
    const diag = diagnoseStudentWeaknesses([], [], [], {
      orphan_q_1: {
        status: "correct",
        stage: 1,
        nextReviewAt: "2026-12-30",
        wrongCount: 0,
        bookmarked: false,
      },
      orphan_q_2: {
        status: "wrong",
        stage: 0,
        nextReviewAt: "2026-12-30",
        wrongCount: 1,
        bookmarked: false,
      },
    });
    expect(diag.totalPracticed).toBe(2);
    expect(diag.totalCorrect).toBe(1);
    expect(diag.totalWrong).toBe(1);
    expect(diag.overallAccuracy).toBe(50);
  });

  it("recognizes Hinglish 'english me batao' requests as English-only mode", async () => {
    const execSpy = vi
      .spyOn(aiProviderService, "executeAICompletion")
      .mockResolvedValue("English explanation");

    await askDishaAITutor("Khejri ke bare me english me batao");
    expect(execSpy.mock.calls[0][0].prompt).toContain("detailed explanation in English");
  });

  it("wires server bonus quota, refund RPC, hedged loser abort, and client double-charge protection", () => {
    const sql = read("supabase/migrations/20261229_disha_ai_quota_and_feedback_fixes.sql");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.daily_feature_bonus");
    expect(sql).toContain("FUNCTION public.grant_daily_feature_bonus");
    expect(sql).toContain("FUNCTION public.refund_feature_quota");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.ai_feedback");

    const gateway = read("supabase/functions/ai-gateway/index.ts");
    expect(gateway).toContain("refundConsumedQuota()");
    expect(gateway).toContain("abortAllExcept(");
    expect(gateway).toContain("cancel()");
    expect(gateway).toContain("emptyPoolFetchedAt");

    const modal = read("src/components/DishaAITutorModal.tsx");
    expect(modal).toContain("if (!rawQuery || isLoading || isStreamingActive) return;");
    expect(modal).toContain("activeRafRef.current");
    expect(modal).toContain("skipServerRpc: true");
    expect(modal).toContain("isUserActivePremium(profile)");
    expect(modal).toContain('!m.id.startsWith("ai_limit_")');
  });
});
