import { AIProvider } from "../types";
import { SUPABASE_URL, SUPABASE_ANON_KEY, supabase } from "../lib/supabase";

export interface AIModelDefinition {
  id: string;
  name: string;
  displayName: string;
  provider: AIProvider;
  description: string;
  recommended?: boolean;
}

export interface GeminiDirectRestOptions {
  apiKey: string;
  model: string;
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  maxOutputTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
  onChunk?: (chunkText: string, accumulated: string) => void;
}

interface GeminiCandidatePayload {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: unknown;
      }>;
    };
  }>;
}

interface GeminiErrorPayload {
  error?: {
    status?: string;
    message?: string;
    details?: Array<{
      reason?: string;
    }>;
  };
}

function extractGeminiCandidateText(payload: unknown): string {
  const parts = (payload as GeminiCandidatePayload | null | undefined)?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((p) => (typeof p?.text === "string" ? p.text : ""))
    .join("");
}

/**
 * Calls the Gemini REST API directly (BYOK fallback path) using native fetch
 * and the `x-goog-api-key` header so the key never appears in the request URL.
 */
export async function callGeminiDirectRest(options: GeminiDirectRestOptions): Promise<string> {
  const {
    apiKey,
    model,
    prompt,
    systemPrompt,
    temperature = 0.7,
    maxOutputTokens = 4096,
    jsonMode = false,
    timeoutMs = 5500,
    signal,
    onChunk,
  } = options;

  const useStream = Boolean(onChunk) && !jsonMode;
  const endpointAction = useStream ? "streamGenerateContent?alt=sse" : "generateContent";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${endpointAction}`;

  const generationConfig: Record<string, unknown> = {
    temperature,
    maxOutputTokens,
  };
  if (jsonMode) {
    generationConfig.responseMimeType = "application/json";
  } else {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const body: Record<string, unknown> = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig,
  };
  if (systemPrompt) {
    body.systemInstruction = { parts: [{ text: systemPrompt }] };
  }

  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err: unknown) {
    if (timedOut) {
      throw new Error(`Gemini timed out with model ${model}`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener("abort", onExternalAbort);
    }
  }

  if (!response.ok) {
    const errData = (await response.json().catch(() => ({}))) as GeminiErrorPayload;
    const apiErr = errData?.error;
    const detailReasons = Array.isArray(apiErr?.details)
      ? apiErr.details.map((d) => d?.reason).filter(Boolean).join(" ")
      : "";
    const statusLabel = apiErr?.status ? `${apiErr.status}: ` : "";
    const msg = apiErr?.message || `HTTP ${response.status} ${response.statusText}`;
    const err = new Error(`Gemini ${statusLabel}${msg}${detailReasons ? ` (${detailReasons})` : ""}`) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  if (!useStream) {
    const data = await response.json();
    return extractGeminiCandidateText(data);
  }

  let accumulated = "";
  const processSseLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line.startsWith("data:")) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    try {
      const parsed = JSON.parse(payload);
      const chunkText = extractGeminiCandidateText(parsed);
      if (chunkText) {
        accumulated += chunkText;
        onChunk?.(chunkText, accumulated);
      }
    } catch {
      // Skip malformed/keepalive SSE frames
    }
  };

  if (response.body && typeof response.body.getReader === "function") {
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    try {
      while (true) {
        if (signal?.aborted) {
          await reader.cancel().catch(() => {});
          break;
        }
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          processSseLine(line);
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const line of buffer.split(/\r?\n/)) {
          processSseLine(line);
        }
      }
    } finally {
      reader.releaseLock();
    }
  } else {
    const rawText = await response.text();
    for (const line of rawText.split(/\r?\n/)) {
      processSseLine(line);
    }
  }

  return accumulated;
}

export async function fetchAvailableGeminiModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      }
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data?.models)) return [];
    return (data.models as Array<{ name?: string; supportedGenerationMethods?: string[] }>)
      .filter((m) => Array.isArray(m?.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
      .map((m) => (m.name || "").replace(/^models\//, ""))
      .filter(Boolean);
  } catch {
    return [];
  }
}

export const PROVIDER_RECOMMENDED_MODELS: Record<AIProvider, AIModelDefinition[]> = {
  cliproxy: [
    {
      id: "gemini-2.0-flash",
      name: "gemini-2.0-flash",
      displayName: "Gemini 2.0 Flash (Fastest)",
      provider: "cliproxy",
      description: "Auto-rotates across 5 Antigravity Pro accounts. Zero quota errors and 5x capacity.",
      recommended: true,
    },
    {
      id: "gemini-1.5-flash",
      name: "gemini-1.5-flash",
      displayName: "Gemini 1.5 Flash (Universal Fallback)",
      provider: "cliproxy",
      description: "Universal production model with high capacity.",
    },
    {
      id: "openrouter/free",
      name: "openrouter/free",
      displayName: "OpenRouter Free (Fallback)",
      provider: "cliproxy",
      description: "Automatic fallback when Google accounts reach temporary limits.",
    },
  ],
  gemini: [
    {
      id: "gemini-flash-lite-latest",
      name: "gemini-flash-lite-latest",
      displayName: "Gemini Flash Lite (Ultra-Fast & Responsive)",
      provider: "gemini",
      description: "Official Google AI ultra-low-latency model optimized for instant chat and rapid exam answers",
      recommended: true,
    },
    {
      id: "gemini-3.5-flash-lite",
      name: "gemini-3.5-flash-lite",
      displayName: "Gemini 3.5 Flash Lite",
      provider: "gemini",
      description: "Next-gen ultra-lightweight reasoning model with zero queue latency",
    },
    {
      id: "gemini-flash-latest",
      name: "gemini-flash-latest",
      displayName: "Gemini Flash Latest",
      provider: "gemini",
      description: "Standard model for detailed comprehensive question breakdowns",
    },
    {
      id: "gemini-3.8-flash",
      name: "gemini-3.8-flash",
      displayName: "Gemini 3.8 Flash",
      provider: "gemini",
      description: "Deep multimodal reasoning Flash engine",
    },
    {
      id: "gemini-2.0-flash-lite",
      name: "gemini-2.0-flash-lite",
      displayName: "Gemini 2.0 Flash Lite",
      provider: "gemini",
      description: "Lightweight, ultra-fast model for instant explanations and rapid chat",
    },
    {
      id: "gemini-1.5-pro",
      name: "gemini-1.5-pro",
      displayName: "Gemini 1.5 Pro (Deep Context & STEM)",
      provider: "gemini",
      description: "Advanced reasoning model for complex STEM and mathematical exams",
    },
  ],
  openai: [
    {
      id: "gpt-4o",
      name: "gpt-4o",
      displayName: "GPT-4o (Omni Flagship)",
      provider: "openai",
      description: "OpenAI's most capable intelligent multimodal model",
      recommended: true,
    },
    {
      id: "gpt-4o-mini",
      name: "gpt-4o-mini",
      displayName: "GPT-4o Mini (Fast & Cost Efficient)",
      provider: "openai",
      description: "Ultra-fast and cost-effective for batch MCQ parsing",
    },
    {
      id: "o3-mini",
      name: "o3-mini",
      displayName: "o3-mini (Reasoning)",
      provider: "openai",
      description: "OpenAI reasoning model for complex logical inferences",
    },
  ],
  claude: [
    {
      id: "claude-3-7-sonnet-20250219",
      name: "claude-3-7-sonnet-20250219",
      displayName: "Claude 3.7 Sonnet (Hybrid Reasoning)",
      provider: "claude",
      description: "Anthropic's latest hybrid reasoning and high-precision model",
      recommended: true,
    },
    {
      id: "claude-3-5-sonnet-20241022",
      name: "claude-3-5-sonnet-20241022",
      displayName: "Claude 3.5 Sonnet",
      provider: "claude",
      description: "Industry leading comprehension, nuanced formatting",
    },
    {
      id: "claude-3-5-haiku-20241022",
      name: "claude-3-5-haiku-20241022",
      displayName: "Claude 3.5 Haiku (Ultra Fast)",
      provider: "claude",
      description: "High speed, lightweight Anthropic model",
    },
  ],
  groq: [
    {
      id: "llama-3.3-70b-versatile",
      name: "llama-3.3-70b-versatile",
      displayName: "Llama 3.3 70B Versatile (Recommended)",
      provider: "groq",
      description: "Highly capable open-weights model on Groq LPUs",
      recommended: true,
    },
    {
      id: "llama-3.1-8b-instant",
      name: "llama-3.1-8b-instant",
      displayName: "Llama 3.1 8B Instant (500+ tok/s)",
      provider: "groq",
      description: "Sub-100ms response time for rapid parsing and verification",
    },
    {
      id: "mixtral-8x7b-32768",
      name: "mixtral-8x7b-32768",
      displayName: "Mixtral 8x7B (High Speed)",
      provider: "groq",
      description: "Fast high-throughput open mixture-of-experts model",
    },
    {
      id: "gemma2-9b-it",
      name: "gemma2-9b-it",
      displayName: "Gemma 2 9B IT",
      provider: "groq",
      description: "Compact efficient model on Groq LPUs",
    },
  ],
  openrouter: [
    {
      id: "deepseek/deepseek-chat",
      name: "deepseek/deepseek-chat",
      displayName: "DeepSeek V3 (Recommended - Affordable & Fast)",
      provider: "openrouter",
      description: "Exceptional cost-efficiency and intelligence via OpenRouter",
      recommended: true,
    },
    {
      id: "deepseek/deepseek-r1",
      name: "deepseek/deepseek-r1",
      displayName: "DeepSeek R1 (Reasoning Master)",
      provider: "openrouter",
      description: "State-of-the-art chain-of-thought reasoning for difficult STEM/Exam questions",
    },
    {
      id: "meta-llama/llama-3.3-70b-instruct",
      name: "meta-llama/llama-3.3-70b-instruct",
      displayName: "Llama 3.3 70B Instruct",
      provider: "openrouter",
      description: "Fast open weights model with strong bilingual capabilities",
    },
    {
      id: "anthropic/claude-3.5-sonnet",
      name: "anthropic/claude-3.5-sonnet",
      displayName: "Claude 3.5 Sonnet",
      provider: "openrouter",
      description: "Nuanced Devanagari Hindi translation and MCQ generation",
    },
    {
      id: "google/gemini-2.0-flash-001",
      name: "google/gemini-2.0-flash-001",
      displayName: "Gemini 2.0 Flash",
      provider: "openrouter",
      description: "Low-latency multimodal model via OpenRouter API",
    },
  ],
};

export interface TestKeyParams {
  provider: AIProvider;
  apiKey: string;
  model?: string;
}

export interface TestKeyResult {
  success: boolean;
  provider: AIProvider;
  model: string;
  latencyMs: number;
  message: string;
  response?: string;
  error?: string;
  quota?: {
    requestsLimit?: number;
    requestsRemaining?: number;
    requestsReset?: string;
    tokensLimit?: number;
    tokensRemaining?: number;
    tokensReset?: string;
  };
}

export interface AICompletionUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface AICompletionMetadata {
  provider?: string;
  model?: string;
  usage?: AICompletionUsage;
  serverTelemetryLogged?: boolean;
  firstTokenMs?: number | null;
  attempts?: number | null;
  idempotencyKey?: string;
}

export interface AICompletionResult extends AICompletionMetadata {
  text: string;
}

export interface ExecuteAICallParams {
  provider: AIProvider;
  apiKey: string;
  model?: string;
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  jsonMode?: boolean;
  queryType?: string;
  purpose?: string;
  idempotencyKey?: string;
  signal?: AbortSignal;
  onRetry?: (failingKey: string) => Promise<{ apiKey: string; model?: string } | null>;
  onChunk?: (chunkText: string, accumulatedText: string) => void;
  onMetadata?: (meta: AICompletionMetadata) => void;
  timeoutMs?: number;
  maxOutputTokens?: number;
}

function withTimeout<T>(promise: Promise<T>, ms: number, errorMsg: string): Promise<T> {
  let timer: any;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(errorMsg)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

function extractQuotaHeaders(headers: Headers) {
  const quota: any = {};
  
  // Try various common header names for requests
  const reqLimit = headers.get("x-ratelimit-limit-requests") || headers.get("ratelimit-limit") || headers.get("x-goog-ratelimit-limit");
  if (reqLimit) quota.requestsLimit = parseInt(reqLimit, 10);
  
  const reqRem = headers.get("x-ratelimit-remaining-requests") || headers.get("ratelimit-remaining") || headers.get("x-goog-ratelimit-remaining");
  if (reqRem) quota.requestsRemaining = parseInt(reqRem, 10);
  
  const reqReset = headers.get("x-ratelimit-reset-requests") || headers.get("ratelimit-reset") || headers.get("x-goog-ratelimit-reset");
  if (reqReset) quota.requestsReset = reqReset;

  // Try various common header names for tokens
  const tokLimit = headers.get("x-ratelimit-limit-tokens") || headers.get("x-goog-ratelimit-limit-tokens");
  if (tokLimit) quota.tokensLimit = parseInt(tokLimit, 10);
  
  const tokRem = headers.get("x-ratelimit-remaining-tokens") || headers.get("x-goog-ratelimit-remaining-tokens");
  if (tokRem) quota.tokensRemaining = parseInt(tokRem, 10);
  
  const tokReset = headers.get("x-ratelimit-reset-tokens") || headers.get("x-goog-ratelimit-reset-tokens");
  if (tokReset) quota.tokensReset = tokReset;

  return Object.keys(quota).length > 0 ? quota : undefined;
}

/**
 * Universal Test Key function supporting Gemini, OpenAI, Claude, and Groq
 */
export async function testAIKeyConnection({
  provider,
  apiKey,
  model,
}: TestKeyParams): Promise<TestKeyResult> {
  const cleanKey = apiKey.trim();
  const startTime = Date.now();

  const selectedModel =
    model?.trim() ||
    PROVIDER_RECOMMENDED_MODELS[provider]?.[0]?.id ||
    "default";

  const CONNECTIVITY_TIMEOUT = 10000; // 10-second timeout

  const fetchWithAbort = async (url: string, options: RequestInit, timeoutMs: number = CONNECTIVITY_TIMEOUT): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      try {
        controller.abort(new Error("Request timed out"));
      } catch {
        controller.abort();
      }
    }, timeoutMs);
    try {
      return await fetch(url, {
        ...options,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    switch (provider) {
      case "cliproxy": {
        const activeModel = (!selectedModel || selectedModel === "default") ? "gemini-2.5-flash" : selectedModel;
        const proxyBaseUrl = (typeof import.meta !== "undefined" && import.meta.env?.VITE_AI_PROXY_URL) || "http://127.0.0.1:8317/v1";
        const authKey = cleanKey || "cliproxy-local";

        let response: Response | null = null;
        try {
          response = await fetchWithAbort(
            `${proxyBaseUrl.replace(/\/+$/, "")}/chat/completions`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${authKey}`,
              },
              body: JSON.stringify({
                model: activeModel,
                messages: [{ role: "user", content: "Respond with 'OK' only." }],
                max_tokens: 10,
                temperature: 0,
              }),
            },
            CONNECTIVITY_TIMEOUT
          );
        } catch {
          response = null;
        }

        const latencyMs = Date.now() - startTime;
        if (!response || !response.ok) {
          const errData = response ? await response.json().catch(() => ({})) : {};
          const errMsg = errData?.error?.message || (response ? `HTTP ${response.status}: ${response.statusText}` : "Proxy not responding. Ensure 'start-ai' is running on port 8317.");
          return {
            success: false,
            provider: "cliproxy",
            model: activeModel,
            latencyMs,
            message: `Antigravity Proxy test failed: ${errMsg}`,
            error: errMsg,
          };
        }

        const data = await response.json();
        const text = data?.choices?.[0]?.message?.content || "OK";
        return {
          success: true,
          provider: "cliproxy",
          model: activeModel,
          latencyMs,
          message: `Antigravity Pro Proxy connected! Model ${activeModel} (5-Account Rotation active) responded in ${latencyMs}ms.`,
          response: text.trim(),
        };
      }

      case "gemini": {
        const initialCandidate = (!selectedModel || selectedModel === "default" || selectedModel.includes("2.0") || selectedModel.includes("1.5") || selectedModel.includes("2.5") || selectedModel === "gemini-flash-latest")
          ? "gemini-flash-lite-latest"
          : selectedModel;
        
        const runTestFetch = async (modelName: string, timeoutMs: number = CONNECTIVITY_TIMEOUT) => {
          return fetchWithAbort(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": cleanKey,
              },
              body: JSON.stringify({
                contents: [{ parts: [{ text: "Respond with 'OK' only." }] }],
                generationConfig: { maxOutputTokens: 5, temperature: 0 }
              })
            },
            timeoutMs
          );
        };

        const candidatesToTry = Array.from(new Set([
          initialCandidate,
          "gemini-flash-lite-latest",
          "gemini-3.5-flash-lite",
          "gemini-flash-latest",
          "gemini-3.8-flash"
        ])).filter(Boolean);

        let response: Response | null = null;
        let activeModel = initialCandidate;
        for (let i = 0; i < candidatesToTry.length; i++) {
          const candidate = candidatesToTry[i];
          activeModel = candidate;
          try {
            response = await runTestFetch(candidate);
            if (response && response.ok) break;
            if (response && !response.ok) {
              const errData = await response.clone().json().catch(() => ({}));
              const errText = errData?.error?.message || "";
              const suggestedMatch = errText.match(/(?:use models\/|use )([a-zA-Z0-9_.-]+)/i);
              if (suggestedMatch && suggestedMatch[1]) {
                const suggested = suggestedMatch[1].replace(/^models\//, "");
                if (!candidatesToTry.includes(suggested)) {
                  candidatesToTry.push(suggested);
                }
              }
            }
          } catch {
            response = null;
          }
        }

        if (!response || !response.ok) {
          const errData = response ? await response.json().catch(() => ({})) : {};
          const errMsg = errData?.error?.message || (response ? `HTTP ${response.status}: ${response.statusText}` : "Request timed out. Please check network.");
          return {
            success: false,
            provider: "gemini",
            model: activeModel,
            latencyMs: Date.now() - startTime,
            message: `Gemini verification failed: ${errMsg}`,
            error: errMsg,
            quota: response ? extractQuotaHeaders(response.headers) : undefined
          };
        }

        const data = await response.json();
        const latencyMs = Date.now() - startTime;
        const quota = extractQuotaHeaders(response.headers);

        return {
          success: true,
          provider: "gemini",
          model: activeModel,
          latencyMs,
          message: `Google Gemini verified! Model ${activeModel} responded in ${latencyMs}ms.`,
          response: data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "OK",
          quota
        };
      }

      case "openai": {
        let activeModel = selectedModel === "default" ? "gpt-4o-mini" : selectedModel;
        const runOpenAIFetch = async (modelName: string) => {
          return fetchWithAbort(
            "https://api.openai.com/v1/chat/completions",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${cleanKey}`,
              },
              body: JSON.stringify({
                model: modelName,
                messages: [{ role: "user", content: "Respond with 'OK' only." }],
                max_tokens: 10,
                temperature: 0,
              }),
            },
            CONNECTIVITY_TIMEOUT
          );
        };

        let response: Response | null = null;
        try {
          response = await runOpenAIFetch(activeModel);
        } catch {
          if (activeModel !== "gpt-4o-mini") {
            activeModel = "gpt-4o-mini";
            try {
              response = await runOpenAIFetch(activeModel);
            } catch {
              response = null;
            }
          }
        }

        if (!response || !response.ok) {
          if (activeModel !== "gpt-4o-mini") {
            activeModel = "gpt-4o-mini";
            try {
              response = await runOpenAIFetch(activeModel);
            } catch {
              response = null;
            }
          }
        }

        const latencyMs = Date.now() - startTime;
        const quota = response ? extractQuotaHeaders(response.headers) : undefined;
        if (!response || !response.ok) {
          const errData = response ? await response.json().catch(() => ({})) : {};
          const errMsg = errData?.error?.message || (response ? `HTTP ${response.status}: ${response.statusText}` : "Request timed out after 7s");
          return {
            success: false,
            provider: "openai",
            model: activeModel,
            latencyMs,
            message: `OpenAI verification failed: ${errMsg}`,
            error: errMsg,
            quota
          };
        }

        const data = await response.json();
        const text = data?.choices?.[0]?.message?.content || "OK";
        return {
          success: true,
          provider: "openai",
          model: activeModel,
          latencyMs,
          message: `OpenAI verified! Model ${activeModel} responded in ${latencyMs}ms.`,
          response: text.trim(),
          quota
        };
      }

      case "claude": {
        let activeModel = selectedModel === "default" ? "claude-3-5-haiku-20241022" : selectedModel;
        const runClaudeFetch = async (modelName: string) => {
          return fetchWithAbort(
            "https://api.anthropic.com/v1/messages",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-api-key": cleanKey,
                "anthropic-version": "2023-06-01",
              },
              body: JSON.stringify({
                model: modelName,
                max_tokens: 10,
                messages: [{ role: "user", content: "Respond with 'OK' only." }],
              }),
            },
            CONNECTIVITY_TIMEOUT
          );
        };

        let response: Response | null = null;
        try {
          response = await runClaudeFetch(activeModel);
        } catch {
          if (activeModel !== "claude-3-5-haiku-20241022") {
            activeModel = "claude-3-5-haiku-20241022";
            try {
              response = await runClaudeFetch(activeModel);
            } catch {
              response = null;
            }
          }
        }

        const latencyMs = Date.now() - startTime;
        const quota = response ? extractQuotaHeaders(response.headers) : undefined;
        if (!response || !response.ok) {
          const errData = response ? await response.json().catch(() => ({})) : {};
          const errMsg = errData?.error?.message || (response ? `HTTP ${response.status}: ${response.statusText}` : "Request timed out after 7s");
          return {
            success: false,
            provider: "claude",
            model: activeModel,
            latencyMs,
            message: `Anthropic Claude verification failed: ${errMsg}`,
            error: errMsg,
            quota
          };
        }

        const data = await response.json();
        const text = data?.content?.[0]?.text || "OK";
        return {
          success: true,
          provider: "claude",
          model: activeModel,
          latencyMs,
          message: `Anthropic Claude verified! Model ${activeModel} responded in ${latencyMs}ms.`,
          response: text.trim(),
          quota
        };
      }

      case "groq": {
        let activeModel = (!selectedModel || selectedModel === "default" || selectedModel === "qwen/qwen3.8-27b" || selectedModel === "llama-3.3-70b-specdec")
          ? "llama-3.3-70b-versatile"
          : selectedModel;

        const runGroqFetch = async (modelToUse: string) => {
          return fetchWithAbort(
            "https://api.groq.com/openai/v1/chat/completions",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${cleanKey}`,
              },
              body: JSON.stringify({
                model: modelToUse,
                messages: [{ role: "user", content: "Respond with 'OK' only." }],
                max_tokens: 15,
                temperature: 0,
              }),
            },
            CONNECTIVITY_TIMEOUT
          );
        };

        let response: Response | null = null;
        try {
          response = await runGroqFetch(activeModel);
        } catch {
          if (activeModel !== "llama-3.1-8b-instant") {
            activeModel = "llama-3.1-8b-instant";
            try {
              response = await runGroqFetch(activeModel);
            } catch {
              response = null;
            }
          }
        }

        if (!response || !response.ok) {
          const errData = response ? await response.clone().json().catch(() => ({})) : {};
          const errMsg = errData?.error?.message || "";
          if (!response || errMsg.includes("decommissioned") || errMsg.includes("does not exist") || errMsg.includes("do not have access") || response?.status === 404) {
            if (activeModel !== "llama-3.1-8b-instant") {
              activeModel = "llama-3.1-8b-instant";
              try {
                response = await runGroqFetch(activeModel);
              } catch {
                response = null;
              }
            }
          }
        }

        const latencyMs = Date.now() - startTime;
        const quota = response ? extractQuotaHeaders(response.headers) : undefined;
        if (!response || !response.ok) {
          const errData = response ? await response.json().catch(() => ({})) : {};
          const errMsg = errData?.error?.message || (response ? `HTTP ${response.status}: ${response.statusText}` : "Request timed out after 7s");
          return {
            success: false,
            provider: "groq",
            model: activeModel,
            latencyMs,
            message: `Groq verification failed: ${errMsg}`,
            error: errMsg,
            quota
          };
        }

        const data = await response.json();
        const text = data?.choices?.[0]?.message?.content || data?.choices?.[0]?.message?.reasoning || "OK";
        return {
          success: true,
          provider: "groq",
          model: activeModel,
          latencyMs,
          message: `Groq LPU verified! Model ${activeModel} responded in ${latencyMs}ms.`,
          response: text.trim() || "OK",
          quota
        };
      }

      case "openrouter": {
        let activeModel = (!selectedModel || selectedModel === "default")
          ? "deepseek/deepseek-chat"
          : selectedModel;

        const runOpenRouterFetch = async (modelToUse: string) => {
          return fetchWithAbort(
            "https://openrouter.ai/api/v1/chat/completions",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${cleanKey}`,
                "HTTP-Referer": "https://dishapyq.online",
                "X-Title": "Disha PYQ",
              },
              body: JSON.stringify({
                model: modelToUse,
                messages: [{ role: "user", content: "Respond with 'OK' only." }],
                max_tokens: 10,
                temperature: 0,
              }),
            },
            CONNECTIVITY_TIMEOUT
          );
        };

        let response: Response | null = null;
        try {
          response = await runOpenRouterFetch(activeModel);
        } catch {
          response = null;
        }

        const latencyMs = Date.now() - startTime;
        const quota = response ? extractQuotaHeaders(response.headers) : undefined;
        if (!response || !response.ok) {
          const errData = response ? await response.json().catch(() => ({})) : {};
          const errMsg = errData?.error?.message || (response ? `HTTP ${response.status}: ${response.statusText}` : "Request timed out after 7s");
          return {
            success: false,
            provider: "openrouter",
            model: activeModel,
            latencyMs,
            message: `OpenRouter verification failed: ${errMsg}`,
            error: errMsg,
            quota
          };
        }

        const data = await response.json();
        const text = data?.choices?.[0]?.message?.content || "OK";
        return {
          success: true,
          provider: "openrouter",
          model: activeModel,
          latencyMs,
          message: `OpenRouter verified! Model ${activeModel} responded in ${latencyMs}ms.`,
          response: text.trim(),
          quota
        };
      }

      default:
        return {
          success: false,
          provider,
          model: selectedModel,
          latencyMs: 0,
          message: `Unsupported AI Provider: ${provider}`,
          error: `Provider '${provider}' is not supported.`,
        };
    }
  } catch (error: any) {
    const latencyMs = Date.now() - startTime;
    let errMsg = error?.message || "Failed to reach provider";
    
    // Better categorization of errors
    if (errMsg.includes("401") || errMsg.includes("unauthorized") || errMsg.includes("invalid api key")) {
      errMsg = "Invalid or unauthorized API key (401).";
    } else if (errMsg.includes("403") || errMsg.includes("permission denied")) {
      errMsg = "Permission or access denied (403).";
    } else if (errMsg.includes("404") || errMsg.includes("not found")) {
      errMsg = "Model or endpoint not found (404).";
    } else if (errMsg.includes("429") || errMsg.includes("quota") || errMsg.includes("rate limit")) {
      errMsg = "Rate limit or quota exceeded (429).";
    } else if (errMsg.includes("500") || errMsg.includes("502") || errMsg.includes("503") || errMsg.includes("504")) {
      errMsg = "Provider server error (5xx).";
    } else if (errMsg.includes("timed out") || errMsg.includes("aborted") || errMsg.includes("AbortError")) {
      errMsg = "Connection timed out. Provider took too long to respond.";
    }

    return {
      success: false,
      provider,
      model: selectedModel,
      latencyMs,
      message: `Connection error: ${errMsg}`,
      error: errMsg,
    };
  }
}

let lastWarmupAt = 0;
const WARMUP_COOLDOWN_MS = 60_000;

/**
 * Silently pre-warms DNS, TLS, Supabase Edge Function isolate, and key-pool
 * cache when the user opens Disha AI so the first message streams faster.
 */
export function warmupAIGateway(): void {
  try {
    if (typeof fetch !== "function" || !SUPABASE_URL || !SUPABASE_ANON_KEY) return;
    const now = Date.now();
    if (now - lastWarmupAt < WARMUP_COOLDOWN_MS) return;
    lastWarmupAt = now;
    void fetch(`${SUPABASE_URL}/functions/v1/ai-gateway`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ action: "ping" }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

/**
 * Universal text/completion generation across Gemini, OpenAI, Claude, and Groq
 */
export async function executeAICompletion({
  provider,
  apiKey,
  model,
  prompt,
  systemPrompt,
  temperature = 0.2,
  jsonMode = false,
  queryType,
  purpose,
  idempotencyKey,
  signal,
  onRetry,
  onChunk,
  onMetadata,
  timeoutMs,
  maxOutputTokens,
}: ExecuteAICallParams): Promise<string> {
  let currentKey = apiKey.trim();
  let currentModel = model?.trim() || PROVIDER_RECOMMENDED_MODELS[provider]?.[0]?.id || "default";
  
  const DEFAULT_TIMEOUT = 18000;
  const GATEWAY_TIMEOUT = 28000;
  const effectiveIdempotencyKey =
    idempotencyKey || `ai_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      switch (provider) {
        case "cliproxy": {
          const messages: any[] = [];
          if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
          messages.push({ role: "user", content: prompt });

          const targetModel = (!currentModel || currentModel === "default") ? "gemini-2.5-flash" : currentModel;
          const body: any = {
            model: targetModel,
            messages,
            temperature,
          };
          if (jsonMode) body.response_format = { type: "json_object" };

          const proxyBaseUrl = (typeof import.meta !== "undefined" && import.meta.env?.VITE_AI_PROXY_URL) || "http://127.0.0.1:8317/v1";
          const authKey = currentKey || "cliproxy-local";

          const response = await withTimeout(
            fetch(`${proxyBaseUrl.replace(/\/+$/, "")}/chat/completions`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${authKey}`,
              },
              signal,
              body: JSON.stringify(body),
            }),
            DEFAULT_TIMEOUT,
            "Antigravity Pro Proxy request timed out after 15s."
          );

          if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData?.error?.message || `Antigravity Proxy error status ${response.status}`);
          }

          const data = await response.json();
          const text = data?.choices?.[0]?.message?.content || "";
          onMetadata?.({ provider: "cliproxy", model: targetModel, serverTelemetryLogged: false });
          return text;
        }

        case "gemini": {
          if (currentKey === "__SERVER_PROXY__") {
            const gatewayUrl = `${SUPABASE_URL}/functions/v1/ai-gateway`;
            let authToken = SUPABASE_ANON_KEY;
            try {
              const { data } = await supabase.auth.getSession();
              if (data?.session?.access_token) {
                authToken = data.session.access_token;
              }
            } catch {}

            const idleMs = timeoutMs || GATEWAY_TIMEOUT;
            const runGatewayAttempt = async (
              useStream: boolean,
              attemptTimeoutOverride?: number
            ): Promise<{ text: string; emittedAny: boolean }> => {
              const effectiveIdleMs = attemptTimeoutOverride || idleMs;
              const headers: Record<string, string> = {
                "Content-Type": "application/json",
                apikey: SUPABASE_ANON_KEY,
                Authorization: `Bearer ${authToken}`,
                ...(useStream ? { Accept: "text/event-stream" } : {}),
              };

              const gatewayController = new AbortController();
              const onExternalAbort = () => {
                try {
                  gatewayController.abort((signal as any)?.reason || new Error("Request aborted"));
                } catch {
                  gatewayController.abort();
                }
              };
              if (signal) {
                if (signal.aborted) {
                  onExternalAbort();
                } else {
                  signal.addEventListener("abort", onExternalAbort, { once: true });
                }
              }

              const maxTotalMs = useStream ? Math.max(effectiveIdleMs + 15_000, 45_000) : effectiveIdleMs;
              let idleTimer: ReturnType<typeof setTimeout> | null = null;
              let totalTimer: ReturnType<typeof setTimeout> | null = null;
              const armIdle = () => {
                if (idleTimer) clearTimeout(idleTimer);
                idleTimer = setTimeout(() => {
                  try {
                    gatewayController.abort(new Error("AI gateway timed out"));
                  } catch {
                    gatewayController.abort();
                  }
                }, effectiveIdleMs);
              };
              armIdle();
              totalTimer = setTimeout(() => {
                try {
                  gatewayController.abort(new Error("AI gateway timed out"));
                } catch {
                  gatewayController.abort();
                }
              }, maxTotalMs);

              let emittedAny = false;
              try {
                const proxyRes = await fetch(gatewayUrl, {
                  method: "POST",
                  headers,
                  signal: gatewayController.signal,
                  body: JSON.stringify({
                    action: "chat",
                    prompt,
                    systemPrompt,
                    model: currentModel,
                    temperature,
                    jsonMode,
                    stream: useStream,
                    ...(typeof maxOutputTokens === "number" && maxOutputTokens > 0 ? { maxOutputTokens } : {}),
                    ...(queryType ? { queryType } : {}),
                    ...(purpose ? { purpose } : {}),
                    idempotencyKey: effectiveIdempotencyKey,
                  }),
                });

                armIdle();

                if (!proxyRes.ok) {
                  const proxyData = await proxyRes.json().catch(() => ({}));
                  if (proxyData?.code === "SERVER_AI_NOT_CONFIGURED") {
                    throw new Error("NO_API_KEY");
                  }
                  // If the gateway already logged this failure server-side,
                  // tell the caller so it does not insert a duplicate client
                  // telemetry row for the same request.
                  if (proxyData?.serverTelemetryLogged) {
                    onMetadata?.({
                      provider: proxyData.provider,
                      model: proxyData.model,
                      serverTelemetryLogged: true,
                    });
                  }
                  const err: any = new Error(proxyData?.error || `AI Gateway error (${proxyRes.status})`);
                  err.status = proxyRes.status;
                  err.code = proxyData?.code;
                  throw err;
                }

                const contentType = String(proxyRes.headers.get("content-type") || "").toLowerCase();
                if (useStream && contentType.includes("text/event-stream") && proxyRes.body) {
                  const reader = proxyRes.body.getReader();
                  const decoder = new TextDecoder();
                  let buffer = "";
                  let accumulated = "";
                  let doneMeta: AICompletionMetadata | null = null;
                  let streamErr: string | null = null;
                  let streamErrorMeta: AICompletionMetadata | null = null;

                  const processStreamLine = (line: string) => {
                    const trimmed = line.trim();
                    if (!trimmed || !trimmed.startsWith("data:")) return;
                    const dataStr = trimmed.slice(5).trim();
                    if (!dataStr || dataStr === "[DONE]") return;
                    try {
                      const evt = JSON.parse(dataStr);
                      if (evt?.type === "delta" && typeof evt.text === "string") {
                        emittedAny = true;
                        accumulated += evt.text;
                        onChunk?.(evt.text, accumulated);
                      } else if (evt?.type === "done") {
                        if (!accumulated && typeof evt.text === "string") {
                          emittedAny = true;
                          accumulated = evt.text;
                          onChunk?.(evt.text, evt.text);
                        }
                        doneMeta = {
                          provider: evt.provider,
                          model: evt.model,
                          usage: evt.usage,
                          serverTelemetryLogged: Boolean(evt.serverTelemetryLogged),
                          firstTokenMs: typeof evt.firstTokenMs === "number" ? evt.firstTokenMs : null,
                          attempts: typeof evt.attempts === "number" ? evt.attempts : null,
                        };
                      } else if (evt?.type === "error") {
                        streamErr = String(evt.error || "AI stream failed");
                        if (evt.serverTelemetryLogged) {
                          streamErrorMeta = {
                            provider: evt.provider,
                            model: evt.model,
                            serverTelemetryLogged: true,
                          };
                        }
                      }
                    } catch {}
                  };

                  try {
                    while (true) {
                      const { value, done } = await reader.read();
                      if (done) break;
                      if (value && value.byteLength > 0) {
                        armIdle();
                      }
                      buffer += decoder.decode(value, { stream: true });
                      const lines = buffer.split(/\r?\n/);
                      buffer = lines.pop() ?? "";
                      for (const line of lines) {
                        processStreamLine(line);
                      }
                    }
                    // Flush any final line that arrived without a trailing
                    // newline (previously dropped, truncating the reply).
                    buffer += decoder.decode();
                    if (buffer.trim()) {
                      for (const line of buffer.split(/\r?\n/)) {
                        processStreamLine(line);
                      }
                    }
                    buffer = "";
                  } finally {
                    try {
                      reader.releaseLock();
                    } catch {}
                  }

                  if (streamErr) {
                    if (streamErrorMeta) {
                      onMetadata?.({ ...(streamErrorMeta as AICompletionMetadata), idempotencyKey: effectiveIdempotencyKey });
                    }
                    const interruptedErr: any = new Error(streamErr);
                    if (accumulated.trim()) {
                      interruptedErr.streamInterrupted = true;
                      interruptedErr.partialText = accumulated;
                    }
                    throw interruptedErr;
                  }
                  if (doneMeta) {
                    onMetadata?.({ ...(doneMeta as AICompletionMetadata), idempotencyKey: effectiveIdempotencyKey });
                  }
                  if (accumulated.trim()) {
                    return { text: accumulated, emittedAny };
                  }
                  throw new Error("Empty response from AI Gateway");
                }

                const proxyData = await proxyRes.json().catch(() => ({}));
                const text = String(proxyData?.text || "");
                onMetadata?.({
                  provider: proxyData?.provider,
                  model: proxyData?.model,
                  usage: proxyData?.usage,
                  serverTelemetryLogged: Boolean(proxyData?.serverTelemetryLogged),
                  firstTokenMs: typeof proxyData?.firstTokenMs === "number" ? proxyData.firstTokenMs : null,
                  attempts: typeof proxyData?.attempts === "number" ? proxyData.attempts : null,
                  idempotencyKey: effectiveIdempotencyKey,
                });
                if (onChunk && text) {
                  emittedAny = true;
                  onChunk(text, text);
                }
                if (text.trim()) {
                  return { text, emittedAny };
                }
                throw new Error("Empty response from AI Gateway");
              } catch (err: any) {
                const reasonMsg = (gatewayController.signal.reason as any)?.message;
                if (gatewayController.signal.aborted && reasonMsg && !signal?.aborted) {
                  const timeoutErr: any = new Error(reasonMsg);
                  timeoutErr.emittedAny = emittedAny;
                  throw timeoutErr;
                }
                if (err && typeof err === "object") {
                  err.emittedAny = emittedAny;
                }
                throw err;
              } finally {
                if (idleTimer) clearTimeout(idleTimer);
                if (totalTimer) clearTimeout(totalTimer);
                if (signal) {
                  signal.removeEventListener("abort", onExternalAbort);
                }
              }
            };

            const wantsStream = Boolean(onChunk) && !jsonMode;
            try {
              const res = await runGatewayAttempt(wantsStream);
              return res.text;
            } catch (firstErr: any) {
              const msg = String(firstErr?.message || "");
              const lowerMsg = msg.toLowerCase();
              const isUserAborted = Boolean(signal?.aborted) || firstErr?.name === "AbortError" || lowerMsg.includes("request aborted");
              const isNonRetryable =
                isUserAborted ||
                msg === "NO_API_KEY" ||
                firstErr?.status === 401 ||
                firstErr?.status === 403 ||
                firstErr?.status === 429 ||
                lowerMsg.includes("limit_exceeded") ||
                lowerMsg.includes("locked_premium_only");
              const shouldFallbackRetry =
                !isNonRetryable &&
                !firstErr?.emittedAny &&
                (lowerMsg.includes("timed out") ||
                  lowerMsg.includes("timeout") ||
                  lowerMsg.includes("empty response") ||
                  firstErr?.status === 502 ||
                  firstErr?.status === 503 ||
                  firstErr?.status === 504);

              if (shouldFallbackRetry) {
                const retryRes = await runGatewayAttempt(false, Math.min(idleMs, 18_000));
                return retryRes.text;
              }
              throw firstErr;
            }
          }

          const rawTarget = (!currentModel || currentModel === "default" || currentModel.includes("2.0") || currentModel.includes("1.5") || currentModel.includes("2.5") || currentModel === "gemini-flash-latest")
            ? "gemini-flash-lite-latest"
            : currentModel;

          const modelsToTry = Array.from(new Set([
            rawTarget,
            "gemini-flash-lite-latest",
            "gemini-flash-latest",
          ])).filter(Boolean);

          const perModelTimeout = timeoutMs || 5500;
          let lastErr: any = null;

          for (let i = 0; i < modelsToTry.length; i++) {
            const mName = modelsToTry[i];
            try {
              const text = await callGeminiDirectRest({
                apiKey: currentKey,
                model: mName,
                prompt,
                systemPrompt,
                temperature,
                maxOutputTokens: 4096,
                jsonMode,
                timeoutMs: perModelTimeout,
                signal,
                onChunk: onChunk && !jsonMode ? onChunk : undefined,
              });
              if (text.trim()) {
                return text;
              }
            } catch (modelErr: any) {
              lastErr = modelErr;
              const errStr = String(modelErr?.message || modelErr || "");
              // Fail fast on bad API key or exhausted quota without masking error with 404
              if (
                errStr.includes("API_KEY_INVALID") ||
                errStr.includes("API key not valid") ||
                errStr.includes("PERMISSION_DENIED") ||
                errStr.includes("RESOURCE_EXHAUSTED") ||
                errStr.includes("429")
              ) {
                throw modelErr;
              }

              // Auto-detect Google suggested replacement model from error message
              const suggestedMatch = errStr.match(/(?:use models\/|use )([a-zA-Z0-9_.-]+)/i);
              if (suggestedMatch && suggestedMatch[1]) {
                const suggested = suggestedMatch[1].replace(/^models\//, "");
                if (!modelsToTry.includes(suggested)) {
                  modelsToTry.push(suggested);
                }
              }
            }
          }

          // If all hardcoded attempts fail, query live models available for this API key
          if (lastErr) {
            try {
              const liveModels = await fetchAvailableGeminiModels(currentKey);
              const flashCandidate = liveModels.find(m => m.includes("lite") && m.includes("flash")) || liveModels.find(m => m.includes("flash")) || liveModels[0];
              if (flashCandidate && !modelsToTry.includes(flashCandidate)) {
                const text = await callGeminiDirectRest({
                  apiKey: currentKey,
                  model: flashCandidate,
                  prompt,
                  systemPrompt,
                  temperature,
                  maxOutputTokens: 4096,
                  jsonMode,
                  timeoutMs: perModelTimeout,
                  signal,
                });
                if (text.trim()) {
                  return text;
                }
              }
            } catch {}
          }

          throw lastErr || new Error("Gemini AI execution failed across all fallbacks.");
        }

        case "openai": {
          const messages: any[] = [];
          if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
          messages.push({ role: "user", content: prompt });

          const body: any = {
            model: currentModel,
            messages,
            temperature,
          };
          if (jsonMode) body.response_format = { type: "json_object" };

          const response = await withTimeout(
            fetch("https://api.openai.com/v1/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${currentKey}`,
              },
              body: JSON.stringify(body),
            }),
            DEFAULT_TIMEOUT,
            "OpenAI request timed out after 30s."
          );

          if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData?.error?.message || `OpenAI error status ${response.status}`);
          }

          const data = await response.json();
          return data?.choices?.[0]?.message?.content || "";
        }

        case "claude": {
          const body: any = {
            model: currentModel,
            max_tokens: 4096,
            messages: [{ role: "user", content: prompt }],
            temperature,
          };
          if (systemPrompt) body.system = systemPrompt;

          const response = await withTimeout(
            fetch("https://api.anthropic.com/v1/messages", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-api-key": currentKey,
                "anthropic-version": "2023-06-01",
              },
              body: JSON.stringify(body),
            }),
            DEFAULT_TIMEOUT,
            "Claude request timed out after 30s."
          );

          if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData?.error?.message || `Claude error status ${response.status}`);
          }

          const data = await response.json();
          return data?.content?.[0]?.text || "";
        }

        case "groq": {
          const messages: any[] = [];
          if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
          messages.push({ role: "user", content: prompt });

          const body: any = {
            model: currentModel,
            messages,
            temperature,
          };
          if (jsonMode) body.response_format = { type: "json_object" };

          const response = await withTimeout(
            fetch("https://api.groq.com/openai/v1/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${currentKey}`,
              },
              body: JSON.stringify(body),
            }),
            DEFAULT_TIMEOUT,
            "Groq request timed out after 30s."
          );

          if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData?.error?.message || `Groq error status ${response.status}`);
          }

          const data = await response.json();
          return data?.choices?.[0]?.message?.content || "";
        }

        case "openrouter": {
          const messages: any[] = [];
          if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
          messages.push({ role: "user", content: prompt });

          const body: any = {
            model: currentModel || "deepseek/deepseek-chat",
            messages,
            temperature,
          };
          if (jsonMode) body.response_format = { type: "json_object" };

          const response = await withTimeout(
            fetch("https://openrouter.ai/api/v1/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${currentKey}`,
                "HTTP-Referer": "https://dishapyq.online",
                "X-Title": "Disha PYQ",
              },
              body: JSON.stringify(body),
            }),
            DEFAULT_TIMEOUT,
            "OpenRouter request timed out after 60s."
          );

          if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData?.error?.message || `OpenRouter error status ${response.status}`);
          }

          const data = await response.json();
          return data?.choices?.[0]?.message?.content || "";
        }

        default:
          throw new Error(`Unsupported provider: ${provider}`);
      }
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      const isRetryable = (errMsg.includes("429") || errMsg.includes("RESOURCE_EXHAUSTED") || errMsg.includes("503"));
      if (isRetryable && onRetry && attempt < 2) {
        const next = await onRetry(currentKey);
        if (next) {
          currentKey = next.apiKey;
          if (next.model) currentModel = next.model;
          continue;
        }
      }
      throw err;
    }
  }
  throw new Error("Max retries exceeded");
}

export async function executeAICompletionWithMeta(params: ExecuteAICallParams): Promise<AICompletionResult> {
  let meta: AICompletionMetadata = {};
  const text = await executeAICompletion({
    ...params,
    onMetadata: (m) => {
      meta = m;
      params.onMetadata?.(m);
    },
  });
  return {
    text,
    provider: meta.provider || params.provider,
    model: meta.model || params.model,
    usage: meta.usage,
    serverTelemetryLogged: meta.serverTelemetryLogged,
  };
}

