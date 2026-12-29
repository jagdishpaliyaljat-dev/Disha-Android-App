import { describe, it, expect, vi, afterEach } from "vitest";
import { callGeminiDirectRest } from "../src/utils/aiProviderService";

describe("callGeminiDirectRest", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("sends x-goog-api-key header (not URL query param) for non-streaming JSON calls", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: "{\"ok\":true}" }],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const result = await callGeminiDirectRest({
      apiKey: "AIzaTestSecretKey123",
      model: "gemini-flash-lite-latest",
      prompt: "Return JSON",
      systemPrompt: "Be concise",
      temperature: 0.2,
      maxOutputTokens: 4096,
      jsonMode: true,
    });

    expect(result).toBe("{\"ok\":true}");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent"
    );
    expect(url).not.toContain("key=");
    expect(url).not.toContain("AIzaTestSecretKey123");

    const headers = init.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe("AIzaTestSecretKey123");
    expect(headers["Content-Type"]).toBe("application/json");

    const body = JSON.parse(String(init.body));
    expect(body.contents).toEqual([{ role: "user", parts: [{ text: "Return JSON" }] }]);
    expect(body.systemInstruction).toEqual({ parts: [{ text: "Be concise" }] });
    expect(body.generationConfig).toEqual({
      temperature: 0.2,
      maxOutputTokens: 4096,
      responseMimeType: "application/json",
    });
  });

  it("parses chunked SSE streams and sends thinkingBudget: 0 when not in jsonMode", async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        // Deliberately split an SSE frame across chunks
        controller.enqueue(
          encoder.encode('data: {"candidates":[{"content":{"parts":[{"text":"Namaste "}]}}]}\n\n')
        );
        controller.enqueue(
          encoder.encode('data: {"candidates":[{"content":{"parts":[{"text":"Dis')
        );
        controller.enqueue(
          encoder.encode('ha"}]}}]}\n\ndata: [DONE]\n\n')
        );
        controller.close();
      },
    });

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      })
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const chunks: Array<{ delta: string; acc: string }> = [];
    const result = await callGeminiDirectRest({
      apiKey: "AIzaStreamKey",
      model: "gemini-flash-latest",
      prompt: "Say hello",
      onChunk: (delta, acc) => chunks.push({ delta, acc }),
    });

    expect(result).toBe("Namaste Disha");
    expect(chunks).toEqual([
      { delta: "Namaste ", acc: "Namaste " },
      { delta: "Disha", acc: "Namaste Disha" },
    ]);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:streamGenerateContent?alt=sse"
    );
    expect(url).not.toContain("AIzaStreamKey");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("AIzaStreamKey");

    const body = JSON.parse(String(init.body));
    expect(body.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
    expect(body.generationConfig.maxOutputTokens).toBe(4096);
  });

  it("surfaces API status and reason details on error responses for fail-fast handling", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 400,
            status: "INVALID_ARGUMENT",
            message: "API key not valid. Please pass a valid API key.",
            details: [{ reason: "API_KEY_INVALID" }],
          },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      )
    );
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(
      callGeminiDirectRest({
        apiKey: "bad-key",
        model: "gemini-flash-lite-latest",
        prompt: "Hi",
      })
    ).rejects.toThrow(/API key not valid.*API_KEY_INVALID/);
  });
});
