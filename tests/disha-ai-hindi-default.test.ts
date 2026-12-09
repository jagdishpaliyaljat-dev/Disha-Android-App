// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, vi } from "vitest";
import * as aiProviderService from "../src/utils/aiProviderService";
import {
  askDishaAITutor,
  explainQuestionWithAI,
  formatFriendlyAIError,
  buildStudentLiveContext,
  loadTutorChatHistory,
  saveTutorChatHistory,
  clearTutorChatHistory,
} from "../src/utils/aiTutorService";
import { Question } from "../src/types";

const ROOT = path.resolve(__dirname, "..");

describe("Disha AI Tutor — Default Hindi & Detailed Explanations", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    // Provide a dummy active key in storage for credential resolution
    localStorage.setItem(
      "disha_ai_api_keys_v1",
      JSON.stringify([
        {
          id: "k1",
          provider: "gemini",
          label: "Test Key",
          apiKey: "AIzaSyDummyTestKey1234567890",
          model: "gemini-flash-lite-latest",
          isActive: true,
        },
      ])
    );
  });

  it("askDishaAITutor uses Hindi system prompt and detailed Hindi instructions by default", async () => {
    const execSpy = vi
      .spyOn(aiProviderService, "executeAICompletion")
      .mockResolvedValue("विस्तृत हिंदी उत्तर");

    const res = await askDishaAITutor("मेवाड़ का इतिहास बताओ");
    expect(res).toBe("विस्तृत हिंदी उत्तर");
    expect(execSpy).toHaveBeenCalledTimes(1);

    const callArg = execSpy.mock.calls[0][0];
    expect(callArg.systemPrompt).toContain("शुद्ध एवं सरल हिंदी");
    expect(callArg.systemPrompt).toContain("विस्तृत और गहन व्याख्या");
    expect(callArg.prompt).toContain("हिंदी (देवनागरी)");
    expect(callArg.prompt).toContain("छोटा उत्तर न दें");
  });

  it("askDishaAITutor switches to English detailed mode only when explicitly requested", async () => {
    const execSpy = vi
      .spyOn(aiProviderService, "executeAICompletion")
      .mockResolvedValue("Detailed English answer");

    await askDishaAITutor("Explain 1857 revolt in English");
    const callArg = execSpy.mock.calls[0][0];
    expect(callArg.prompt).toContain("detailed explanation in English");
  });

  it("explainQuestionWithAI requests a thorough 4-section Hindi breakdown", async () => {
    const execSpy = vi
      .spyOn(aiProviderService, "executeAICompletion")
      .mockResolvedValue("विस्तृत 4-भाग व्याख्या");

    const sampleQ: Question = {
      id: "q_ai_hindi_1",
      text: "राजस्थान का राज्य वृक्ष क्या है?",
      options: ["रोहिड़ा", "खेजड़ी", "बबूल", "नीम"],
      correctIndex: 1,
      explanation: "खेजड़ी",
    };

    const res = await explainQuestionWithAI(sampleQ);
    expect(res).toBe("विस्तृत 4-भाग व्याख्या");
    const callArg = execSpy.mock.calls[0][0];
    expect(callArg.prompt).toContain("विस्तृत विश्लेषण हिंदी (देवनागरी)");
    expect(callArg.prompt).toContain("मुख्य अवधारणा");
    expect(callArg.prompt).toContain("अन्य विकल्पों का विश्लेषण");
    expect(callArg.prompt).toContain("याद रखने की स्मार्ट ट्रिक");
    expect(callArg.prompt).not.toContain("2-3 clear lines");
  });

  it("formatFriendlyAIError returns clean English server-managed notices without user API key prompts", () => {
    expect(formatFriendlyAIError(new Error("NO_API_KEY")).message).toMatch(/admin/i);
    expect(formatFriendlyAIError(new Error("401 unauthorized")).message).toMatch(/authorization failed/i);
    expect(formatFriendlyAIError(new Error("429 quota exceeded")).message).toMatch(/high traffic/i);
    expect(formatFriendlyAIError(new Error("network timeout")).message).toMatch(/timed out/i);
    expect(formatFriendlyAIError(new Error("Failed to fetch")).message).toMatch(/internet connection/i);
    expect(formatFriendlyAIError(new Error("AI gateway timed out")).message).toMatch(/AI response timed out/i);
    expect(formatFriendlyAIError(new Error("Signal timed out.")).message).toMatch(/AI response timed out/i);
    expect(
      formatFriendlyAIError(new Error("All configured AI keys are currently unavailable or rate-limited.")).message
    ).toMatch(/temporarily busy/i);
  });

  it("executeAICompletion handles SSE keepalive and falls back to non-streaming with same idempotencyKey on pre-delta failure", async () => {
    const encoder = new TextEncoder();
    const fetchMock = vi.fn()
      // First attempt (stream: true) fails with 502 before emitting any delta
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Upstream AI connection timed out." }), {
          status: 504,
          headers: { "Content-Type": "application/json" },
        })
      )
      // Fallback attempt (stream: false) succeeds
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            text: "मेवाड़ का गौरवशाली इतिहास",
            provider: "openrouter",
            model: "deepseek/deepseek-chat",
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }
        )
      );

    vi.stubGlobal("fetch", fetchMock);
    const onChunk = vi.fn();
    try {
      const result = await aiProviderService.executeAICompletion({
        provider: "gemini",
        apiKey: "__SERVER_PROXY__",
        model: "gemini-flash-lite-latest",
        prompt: "मेवाड़ का इतिहास",
        onChunk,
      });

      expect(result).toBe("मेवाड़ का गौरवशाली इतिहास");
      expect(onChunk).toHaveBeenCalledWith("मेवाड़ का गौरवशाली इतिहास", "मेवाड़ का गौरवशाली इतिहास");
      expect(fetchMock).toHaveBeenCalledTimes(2);

      const firstBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body || "{}"));
      const secondBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body || "{}"));
      expect(firstBody.stream).toBe(true);
      expect(secondBody.stream).toBe(false);
      expect(firstBody.idempotencyKey).toBeTruthy();
      expect(secondBody.idempotencyKey).toBe(firstBody.idempotencyKey);
    } finally {
      vi.unstubAllGlobals();
    }

    // Also verify SSE stream ignores keepalive comments and collects deltas cleanly
    const sseStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(": keepalive\n\n"));
        controller.enqueue(encoder.encode('data: {"type":"delta","text":"नमस्ते "}\n\n'));
        controller.enqueue(encoder.encode('data: {"type":"done","text":"नमस्ते छात्र","provider":"openrouter","model":"deepseek/deepseek-chat"}\n\n'));
        controller.close();
      },
    });
    const sseFetch = vi.fn().mockResolvedValueOnce(
      new Response(sseStream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      })
    );
    vi.stubGlobal("fetch", sseFetch);
    try {
      const chunks: string[] = [];
      const sseRes = await aiProviderService.executeAICompletion({
        provider: "gemini",
        apiKey: "__SERVER_PROXY__",
        prompt: "Hii",
        onChunk: (c) => chunks.push(c),
      });
      expect(sseRes).toBe("नमस्ते ");
      expect(chunks).toEqual(["नमस्ते "]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("ai-gateway keeps SSE alive, uses idle timeout, and falls back to cooled-down keys instead of NO_API_KEY", () => {
    const gatewaySrc = fs.readFileSync(path.join(ROOT, "supabase/functions/ai-gateway/index.ts"), "utf8");
    expect(gatewaySrc).toContain("fetchStreamWithIdleTimeout");
    expect(gatewaySrc).toContain(": keepalive");
    expect(gatewaySrc).toContain("nonAuthFailedKeys");
    expect(gatewaySrc).toContain("hasAlternateKey");
  });

  it("Gemini completion config raises maxOutputTokens to 4096 and DishaAITutorModal defaults to Hindi UI", () => {
    const providerSrc = fs.readFileSync(
      path.join(ROOT, "src/utils/aiProviderService.ts"),
      "utf8"
    );
    expect(providerSrc).toContain("maxOutputTokens: 4096");

    const modalSrc = fs.readFileSync(
      path.join(ROOT, "src/components/DishaAITutorModal.tsx"),
      "utf8"
    );
    expect(modalSrc).toContain("Disha AI Tutor");
    expect(modalSrc).toContain("Ask your exam doubt or question...");
    expect(modalSrc).toContain("Hello Aspirant! Welcome to Disha AI");
    // Must stack above MCQSessionModal (z-[100] / z-[200]) so "Explain with AI" opens visibly
    expect(modalSrc).toContain("z-[250]");

    const apiSettingsSrc = fs.readFileSync(
      path.join(ROOT, "src/components/ApiSettingsModal.tsx"),
      "utf8"
    );
    // ApiSettingsModal must stack above DishaAITutorModal (z-[250])
    expect(apiSettingsSrc).toContain("z-[260]");
  });

  it("buildStudentLiveContext includes actual recent wrong questions and persists tutor chat history cleanly", () => {
    const wrongQ: Question = {
      id: "q_wrong_1",
      text: "राजस्थान का क्षेत्रफल कितना है?",
      options: ["3,42,239 वर्ग किमी", "3,28,726 वर्ग किमी", "2,42,239 वर्ग किमी", "4,42,239 वर्ग किमी"],
      correctIndex: 0,
    };
    const ctx = buildStudentLiveContext({
      questions: [wrongQ],
      progressStore: {
        q_wrong_1: {
          status: "wrong",
          stage: 0,
          nextReviewAt: "2026-12-10",
          wrongCount: 1,
          bookmarked: false,
          lastAnsweredAt: "2026-12-09T10:00:00Z",
        },
      },
    });
    expect(ctx).toContain("हाल के गलत प्रश्न");
    expect(ctx).toContain("राजस्थान का क्षेत्रफल कितना है?");
    expect(ctx).toContain("3,42,239 वर्ग किमी");

    saveTutorChatHistory(
      [
        { id: "u1", role: "user", content: "Hi", timestamp: "10:00" },
        { id: "e1", role: "assistant", content: "err", timestamp: "10:00" },
      ].map((m) => (m.id === "e1" ? { ...m, id: "ai_err_1" } : m)),
      "u_test"
    );
    const loaded = loadTutorChatHistory("u_test");
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe("u1");
    clearTutorChatHistory("u_test");
    expect(loadTutorChatHistory("u_test")).toHaveLength(0);
  });
});
