import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { checkDistributedRateLimit, getClientIp } from "../_shared/rateLimit.ts";
import { buildCorsHeaders, FALLBACK_ADMIN_EMAILS } from "../_shared/http.ts";
import { decryptSecret, encryptSecret, getEncryptionSecret } from "../_shared/secretCrypto.ts";

const ALLOWED_PROVIDERS = new Set([
  "gemini",
  "openrouter",
  "openai",
  "claude",
  "groq",
  "cliproxy",
]);

const corsHeaders = (origin: string | null): Record<string, string> =>
  buildCorsHeaders(origin, { allowVercelPreview: true });

async function decryptKeyRow<T extends { api_key?: string | null }>(row: T): Promise<T> {
  if (!row || !row.api_key) return row;
  try {
    return { ...row, api_key: await decryptSecret(row.api_key) };
  } catch (err) {
    console.error("[ai-gateway] Failed to decrypt stored API key:", err instanceof Error ? err.message : String(err));
    return { ...row, api_key: "" };
  }
}

function maskKey(key: string): string {
  const clean = String(key || "").trim();
  if (!clean) return "";
  if (clean.length <= 6) return "••••••••";
  return `••••••••••••${clean.slice(-4)}`;
}

// Simple per-instance sliding window rate limit for chat
const CHAT_WINDOW_MS = 60_000;
const CHAT_MAX_REQ = 30;
const GUEST_CHAT_MAX_REQ = 12;
const GUEST_CHAT_DAILY_WINDOW_MS = 86_400_000;
const GUEST_CHAT_DAILY_MAX_REQ = 20;
const chatHits = new Map<string, { start: number; count: number }>();
const guestDailyHits = new Map<string, { start: number; count: number }>();

// Per-isolate cache for active AI key pool & rotation policy so DB pool pressure never stalls chat.
// Failures update the cache immediately and admin edits invalidate it, so 5m TTL + stale-while-revalidate
// eliminates repeated multi-second DB reads before the LLM can start streaming.
const KEY_POOL_CACHE_TTL_MS = 300_000;
let cachedKeyPool: {
  keys: any[];
  policy: string;
  rrIndex: number;
  fetchedAt: number;
} | null = null;
let keyPoolRefreshInFlight: Promise<any> | null = null;
let emptyPoolFetchedAt = 0;
const EMPTY_POOL_CACHE_TTL_MS = 15_000;
let localRrOffset = 0;

function invalidateKeyPoolCache() {
  cachedKeyPool = null;
  emptyPoolFetchedAt = 0;
}

function withSoftTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

function isChatRateLimited(key: string, maxReq = CHAT_MAX_REQ): boolean {
  const now = Date.now();
  if (chatHits.size > 5000) {
    for (const [k, v] of chatHits.entries()) {
      if (now - v.start > CHAT_WINDOW_MS) chatHits.delete(k);
    }
  }
  const entry = chatHits.get(key);
  if (!entry || now - entry.start > CHAT_WINDOW_MS) {
    chatHits.set(key, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > maxReq;
}

async function isAuthorizedAdmin(adminClient: any, req: Request): Promise<{ ok: boolean; status: number; user?: any; error?: string }> {
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return { ok: false, status: 401, error: "Admin authentication required" };
  }

  const { data: authData, error: authErr } = await adminClient.auth.getUser(token);
  const user = authData?.user;
  if (authErr || !user) {
    return { ok: false, status: 401, error: "Invalid or expired admin session" };
  }

  const emailLower = String(user.email || "").trim().toLowerCase();
  const allowedEmails = new Set(FALLBACK_ADMIN_EMAILS.map((e) => e.toLowerCase()));

  try {
    const { data: setting } = await adminClient
      .from("app_settings")
      .select("value")
      .eq("key", "admin_emails")
      .maybeSingle();
    const list = Array.isArray(setting?.value)
      ? setting.value
      : Array.isArray(setting?.value?.emails)
        ? setting.value.emails
        : [];
    for (const item of list) {
      if (typeof item === "string" && item.trim()) {
        allowedEmails.add(item.trim().toLowerCase());
      }
    }
  } catch {
    // Non-fatal
  }

  let profileRole = "";
  let staffRole = "";
  let staffStatus = "active";
  try {
    const { data: profile } = await adminClient
      .from("profiles")
      .select("role, staff_role, staff_status")
      .eq("id", user.id)
      .maybeSingle();
    profileRole = String(profile?.role || "").toLowerCase();
    staffRole = String(profile?.staff_role || "").toLowerCase();
    staffStatus = String(profile?.staff_status || "active").toLowerCase();
  } catch {
    // Non-fatal
  }

  if (staffStatus === "suspended") {
    return { ok: false, status: 403, error: "Staff account is suspended" };
  }

  const appRole = String(user.app_metadata?.role || "").toLowerCase();
  const isAdmin =
    allowedEmails.has(emailLower) ||
    ["admin", "super_admin"].includes(appRole) ||
    ["admin", "super_admin"].includes(profileRole) ||
    ["admin", "super_admin"].includes(staffRole);

  if (!isAdmin) {
    return { ok: false, status: 403, error: "Admin privileges required" };
  }

  return { ok: true, status: 200, user };
}

const PROVIDER_SPEED_RANK: Record<string, number> = {
  groq: 0,
  gemini: 1,
  openai: 2,
  claude: 3,
  openrouter: 4,
};

export interface UsageStats {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

const MODEL_PRICING: Record<string, { inputPerM: number; outputPerM: number }> = {
  "gemini-flash-lite-latest": { inputPerM: 0.075, outputPerM: 0.30 },
  "gemini-flash-latest": { inputPerM: 0.10, outputPerM: 0.40 },
  "gemini-2.0-flash": { inputPerM: 0.10, outputPerM: 0.40 },
  "gemini-2.5-flash": { inputPerM: 0.15, outputPerM: 0.60 },
  "gemini-2.5-pro": { inputPerM: 1.25, outputPerM: 5.00 },
  "gpt-4o-mini": { inputPerM: 0.15, outputPerM: 0.60 },
  "gpt-4o": { inputPerM: 2.50, outputPerM: 10.00 },
  "claude-3-5-haiku-20241022": { inputPerM: 0.80, outputPerM: 4.00 },
  "claude-3-5-sonnet-20241022": { inputPerM: 3.00, outputPerM: 15.00 },
  "claude-3-7-sonnet-20250219": { inputPerM: 3.00, outputPerM: 15.00 },
  "llama-3.3-70b-versatile": { inputPerM: 0.59, outputPerM: 0.79 },
  "llama-3.1-8b-instant": { inputPerM: 0.05, outputPerM: 0.08 },
  "deepseek/deepseek-chat": { inputPerM: 0.14, outputPerM: 0.28 },
  "deepseek/deepseek-r1": { inputPerM: 0.55, outputPerM: 2.19 },
  default: { inputPerM: 0.10, outputPerM: 0.40 },
};

function estimateTokensFallback(text: string): number {
  if (!text) return 0;
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  return Math.max(1, Math.ceil(text.length / (hasDevanagari ? 3.2 : 3.8)));
}

function normalizeUsage(
  rawUsage: Partial<UsageStats> | undefined,
  prompt: string,
  systemPrompt: string,
  responseText: string
): UsageStats {
  const inputTokens =
    typeof rawUsage?.inputTokens === "number" && rawUsage.inputTokens > 0
      ? Math.round(rawUsage.inputTokens)
      : estimateTokensFallback(prompt) + estimateTokensFallback(systemPrompt);
  const outputTokens =
    typeof rawUsage?.outputTokens === "number" && rawUsage.outputTokens > 0
      ? Math.round(rawUsage.outputTokens)
      : estimateTokensFallback(responseText);
  const totalTokens =
    typeof rawUsage?.totalTokens === "number" && rawUsage.totalTokens > 0
      ? Math.round(rawUsage.totalTokens)
      : inputTokens + outputTokens;
  return { inputTokens, outputTokens, totalTokens };
}

function calculateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = MODEL_PRICING[String(model || "").toLowerCase()] || MODEL_PRICING.default;
  const cost = (inputTokens / 1_000_000) * pricing.inputPerM + (outputTokens / 1_000_000) * pricing.outputPerM;
  return Number(cost.toFixed(6));
}

async function recordServerTelemetry(
  adminClient: any,
  params: {
    userId: string;
    userName: string;
    provider: string;
    model: string;
    queryType: string;
    prompt: string;
    responseText: string;
    usage: UsageStats;
    latencyMs: number;
    status: "success" | "error";
    errorMessage?: string;
    firstTokenMs?: number | null;
    attempts?: number;
  }
): Promise<boolean> {
  try {
    const id = `ai_srv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const estimatedCostUsd = calculateCostUsd(params.model, params.usage.inputTokens, params.usage.outputTokens);
    const { error } = await adminClient.from("ai_telemetry").insert({
      id,
      user_id: params.userId || "anonymous",
      user_name: params.userName || "Student",
      provider: params.provider,
      model: params.model,
      query_type: params.queryType || "doubt",
      input_messages: 1,
      output_messages: params.status === "success" ? 1 : 0,
      input_chars: params.prompt.length,
      output_chars: params.responseText.length,
      input_tokens: params.usage.inputTokens,
      output_tokens: params.usage.outputTokens,
      total_tokens: params.usage.totalTokens,
      latency_ms: params.latencyMs,
      first_token_ms: params.firstTokenMs ?? null,
      attempts: params.attempts ?? 1,
      status: params.status,
      error_message: params.errorMessage ? params.errorMessage.slice(0, 240) : null,
      prompt_snippet: params.prompt.slice(0, 80),
      response_snippet: params.responseText.slice(0, 100),
      estimated_cost_usd: estimatedCostUsd,
      created_at: new Date().toISOString(),
    });
    return !error;
  } catch {
    return false;
  }
}

function extractOpenAIText(data: any): string {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part: any) => (typeof part?.text === "string" ? part.text : ""))
      .join("");
  }
  return "";
}

export async function callProviderChat(params: {
  provider: string;
  apiKey: string;
  model: string;
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  jsonMode?: boolean;
  responseSchema?: Record<string, unknown> | null;
  timeoutMs?: number;
  maxOutputTokens?: number;
  fastJson?: boolean;
}): Promise<{ text: string; model: string; usage?: Partial<UsageStats>; truncated?: boolean }> {
  const { provider, apiKey, model, prompt, systemPrompt = "", temperature = 0.2, jsonMode = false, responseSchema = null, timeoutMs, maxOutputTokens: maxOutOverride, fastJson = false } = params;
  const reqTimeoutMs = timeoutMs ?? (jsonMode ? 24_000 : 30_000);
  // Video-notes (transcript path) needs a much larger output budget than a
  // chat reply; chat callers keep the historical 3072/8192 defaults.
  const jsonMaxOut = maxOutOverride ?? 3072;

  if (provider === "gemini") {
    // Flash-Lite first: it is the fastest Gemini alias and historically the
    // only one that answers within the per-attempt timeout when the heavier
    // flash-latest alias is overloaded (which used to burn the whole budget).
    const modelsToTry = Array.from(
      new Set([
        "gemini-flash-lite-latest",
        model && !model.includes("1.5") ? model : "gemini-flash-lite-latest",
      ])
    );

    const baseGenerationConfig: Record<string, unknown> = {
      temperature,
      maxOutputTokens: jsonMode ? jsonMaxOut : (maxOutOverride ?? 8192),
      ...(jsonMode ? { responseMimeType: "application/json" } : {}),
      ...(jsonMode && responseSchema ? { responseSchema } : {}),
    };

    const thinkingPayloadForModel = (mName: string): Record<string, unknown> => {
      // Gemini 3.5+ uses thinkingLevel ("MINIMAL") while 2.5 uses thinkingBudget (0)
      if (/^gemini-3\./i.test(mName) || mName === "gemini-flash-lite-latest") {
        return { thinkingConfig: { thinkingLevel: "MINIMAL" } };
      }
      return { thinkingConfig: { thinkingBudget: 0 } };
    };

    const makePayload = (mName: string, includeFastThinking: boolean): Record<string, unknown> => ({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        ...baseGenerationConfig,
        ...(includeFastThinking ? thinkingPayloadForModel(mName) : {}),
      },
      ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
    });

    let lastStatus = 500;
    let lastMsg = "Gemini request failed";

    for (const mName of modelsToTry) {
      const useFastThinking = (!jsonMode || fastJson) && !mName.includes("pro");
      let res: Response;
      try {
        res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mName)}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            signal: AbortSignal.timeout(reqTimeoutMs),
            body: JSON.stringify(makePayload(mName, useFastThinking)),
          }
        );

        // Clean fallback if a specific Gemini model alias does not accept thinkingConfig
        if (res.status === 400 && useFastThinking) {
          res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mName)}:generateContent`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey,
              },
              signal: AbortSignal.timeout(reqTimeoutMs),
              body: JSON.stringify(makePayload(mName, false)),
            }
          );
        }
      } catch (fetchErr: any) {
        const msg = String(fetchErr?.message || "Gemini request timed out");
        lastStatus = 504;
        lastMsg = msg;
        if (/timed?\s*out|TimeoutError/i.test(msg)) {
          break;
        }
        continue;
      }

      if (res.status === 404) {
        lastStatus = 404;
        continue;
      }

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        lastStatus = res.status;
        lastMsg = data?.error?.message || `Gemini HTTP ${res.status}`;
        if (res.status === 401 || res.status === 403 || res.status === 429) {
          const err: any = new Error(lastMsg);
          err.status = res.status;
          throw err;
        }
        continue;
      }

      const candidate0 = data?.candidates?.[0];
      const finishReason = String(candidate0?.finishReason || "");
      const text = (candidate0?.content?.parts || [])
        .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
        .join("");
      if (text.trim()) {
        const meta = data?.usageMetadata;
        const usage: Partial<UsageStats> | undefined = meta
          ? {
              inputTokens: Number(meta.promptTokenCount || 0) || undefined,
              outputTokens: Number(meta.candidatesTokenCount || 0) || undefined,
              totalTokens: Number(meta.totalTokenCount || 0) || undefined,
            }
          : undefined;
        return { text, model: mName, usage, truncated: finishReason === "MAX_TOKENS" };
      }
      lastStatus = 502;
      lastMsg = `Gemini (${mName}) returned an empty response`;
    }

    const err: any = new Error(lastMsg);
    err.status = lastStatus;
    throw err;
  }

  if (provider === "claude") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      signal: AbortSignal.timeout(reqTimeoutMs),
      body: JSON.stringify({
        model: model || "claude-3-5-haiku-20241022",
        max_tokens: jsonMode ? jsonMaxOut : (maxOutOverride ?? 8192),
        temperature,
        ...(systemPrompt ? { system: systemPrompt } : {}),
        messages: [{ role: "user", content: prompt }],
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err: any = new Error(data?.error?.message || `Claude HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    const text = Array.isArray(data?.content)
      ? data.content
          .map((block: any) => (typeof block?.text === "string" ? block.text : ""))
          .join("")
      : String(data?.content?.[0]?.text || "");
    if (!text.trim()) {
      const err: any = new Error("Claude returned an empty response");
      err.status = 502;
      throw err;
    }
    const usage: Partial<UsageStats> | undefined = data?.usage
      ? {
          inputTokens: Number(data.usage.input_tokens || 0) || undefined,
          outputTokens: Number(data.usage.output_tokens || 0) || undefined,
        }
      : undefined;
    return { text, model: model || "claude-3-5-haiku-20241022", usage };
  }

  if (provider === "cliproxy") {
    const err: any = new Error("Local proxy cannot be invoked from cloud Edge Function");
    err.status = 400;
    throw err;
  }

  // OpenAI-compatible providers: openrouter, openai, groq
  const endpoint =
    provider === "groq"
      ? "https://api.groq.com/openai/v1/chat/completions"
      : provider === "openrouter"
        ? "https://openrouter.ai/api/v1/chat/completions"
        : "https://api.openai.com/v1/chat/completions";

  const messages: Array<{ role: string; content: string }> = [];
  if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
  messages.push({ role: "user", content: prompt });

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === "openrouter") {
    headers["HTTP-Referer"] = "https://dishapyq.online";
    headers["X-Title"] = "Disha PYQ";
  }

  const sendRequest = async (includeJsonResponseFormat: boolean, timeoutForAttempt: number) => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(timeoutForAttempt),
      body: JSON.stringify({
        model: model || (provider === "groq" ? "llama-3.3-70b-versatile" : provider === "openrouter" ? "deepseek/deepseek-chat" : "gpt-4o-mini"),
        messages,
        temperature,
        max_tokens: jsonMode ? jsonMaxOut : (maxOutOverride ?? 8192),
        ...(includeJsonResponseFormat ? { response_format: { type: "json_object" } } : {}),
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || data?.error) {
      const parsedErrStatus = Number(data?.error?.code || res.status || 502);
      const err: any = new Error(data?.error?.message || `${provider} HTTP ${res.status}`);
      err.status = Number.isFinite(parsedErrStatus) && parsedErrStatus >= 400 ? parsedErrStatus : 502;
      throw err;
    }
    return { res, data };
  };

  let { data } = await sendRequest(jsonMode, reqTimeoutMs);
  let text = extractOpenAIText(data);
  if (!text.trim() && provider === "openrouter" && jsonMode) {
    // Some OpenRouter upstream providers return empty content with json_object response_format.
    const retryTimeoutMs = Math.min(Math.max(reqTimeoutMs, 10_000), 35_000);
    ({ data } = await sendRequest(false, retryTimeoutMs));
    text = extractOpenAIText(data);
  }
  const choice0 = data?.choices?.[0];
  const finishReason0 = choice0?.finish_reason ? String(choice0.finish_reason) : "";
  if (!text.trim()) {
    const choiceError = choice0?.error?.message ? String(choice0.error.message) : "";
    const detail = [
      finishReason0 ? `finish_reason=${finishReason0}` : "",
      choiceError ? `error=${choiceError}` : "",
    ].filter(Boolean).join(", ");
    const err: any = new Error(`${provider} returned an empty response${detail ? ` (${detail})` : ""}`);
    err.status = 502;
    throw err;
  }
  const usage: Partial<UsageStats> | undefined = data?.usage
    ? {
        inputTokens: Number(data.usage.prompt_tokens || 0) || undefined,
        outputTokens: Number(data.usage.completion_tokens || 0) || undefined,
        totalTokens: Number(data.usage.total_tokens || 0) || undefined,
      }
    : undefined;
  return { text, model: data?.model || model, usage, truncated: finishReason0 === "length" };
}

async function consumeSseLines(
  body: ReadableStream<Uint8Array>,
  onEvent: (dataStr: string) => void,
  onActivity?: () => void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        onActivity?.();
      }
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith("data:")) continue;
        const dataStr = trimmed.slice(5).trim();
        if (dataStr) onEvent(dataStr);
      }
    }
    if (buffer.trim().startsWith("data:")) {
      const dataStr = buffer.trim().slice(5).trim();
      if (dataStr) onEvent(dataStr);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {}
  }
}

/**
 * Fetches an upstream SSE stream with separate connection/first-byte, per-chunk idle,
 * and overall safety timeouts so stalled connections fail fast while active streams finish.
 */
async function fetchStreamWithIdleTimeout(
  url: string,
  init: RequestInit,
  options: { connectMs?: number; idleMs?: number; maxTotalMs?: number; signal?: AbortSignal } = {}
): Promise<{ response: Response; touch: () => void; cleanup: () => void }> {
  const connectMs = options.connectMs ?? 8_000;
  const idleMs = options.idleMs ?? 15_000;
  const maxTotalMs = options.maxTotalMs ?? 90_000;
  const externalSignal = options.signal;

  const controller = new AbortController();
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let totalTimer: ReturnType<typeof setTimeout> | null = null;

  const onExternalAbort = () => {
    try {
      controller.abort((externalSignal as any)?.reason || new Error("Stream cancelled"));
    } catch {
      controller.abort();
    }
  };
  if (externalSignal) {
    if (externalSignal.aborted) {
      onExternalAbort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const abortWithTimeout = (msg: string) => {
    const err: any = new Error(msg);
    err.status = 504;
    try {
      controller.abort(err);
    } catch {
      controller.abort();
    }
  };

  const armIdleTimer = (ms: number, msg: string) => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => abortWithTimeout(msg), ms);
  };

  totalTimer = setTimeout(() => abortWithTimeout("Upstream AI stream exceeded max duration."), maxTotalMs);
  armIdleTimer(connectMs, "Upstream AI connection timed out.");

  const touch = () => {
    armIdleTimer(idleMs, "Upstream AI stream stalled.");
  };

  const cleanup = () => {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    if (totalTimer) {
      clearTimeout(totalTimer);
      totalTimer = null;
    }
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  };

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    // Headers arrived; switch to chunk idle timeout while reading stream
    touch();
    return { response, touch, cleanup };
  } catch (err: any) {
    cleanup();
    if (externalSignal?.aborted) {
      const cancelErr: any = new Error("Stream cancelled");
      cancelErr.name = "AbortError";
      cancelErr.status = 499;
      throw cancelErr;
    }
    const timedOut = controller.signal.aborted || err?.name === "TimeoutError" || /timed?\s*out/i.test(String(err?.message || ""));
    if (timedOut) {
      const timeoutErr: any = new Error(
        (controller.signal.reason as any)?.message || err?.message || "Upstream AI request timed out."
      );
      timeoutErr.status = 504;
      throw timeoutErr;
    }
    throw err;
  }
}

export async function callProviderChatStream(params: {
  provider: string;
  apiKey: string;
  model: string;
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  connectMs?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal;
  onDelta: (delta: string) => void;
}): Promise<{ text: string; model: string; usage?: Partial<UsageStats> }> {
  const { provider, apiKey, model, prompt, systemPrompt = "", temperature = 0.2, connectMs, maxOutputTokens, signal, onDelta } = params;
  const resolvedMaxOutputTokens =
    typeof maxOutputTokens === "number" && Number.isFinite(maxOutputTokens)
      ? Math.min(8192, Math.max(256, Math.round(maxOutputTokens)))
      : 8192;

  if (provider === "cliproxy") {
    const err: any = new Error("Local proxy cannot be invoked from cloud Edge Function");
    err.status = 400;
    throw err;
  }

  if (provider === "gemini") {
    // Flash-Lite first (see callProviderChat): avoids spending the connect
    // budget on the overloaded flash-latest alias before any token arrives.
    const modelsToTry = Array.from(
      new Set([
        "gemini-flash-lite-latest",
        model && !model.includes("1.5") ? model : "gemini-flash-lite-latest",
      ])
    );

    const makePayload = (includeZeroThinking: boolean): Record<string, unknown> => ({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature,
        maxOutputTokens: resolvedMaxOutputTokens,
        ...(includeZeroThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
      ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
    });

    let lastStatus = 500;
    let lastMsg = "Gemini stream failed";

    for (const mName of modelsToTry) {
      const useZeroThinking = !mName.includes("pro");
      let streamReq: { response: Response; touch: () => void; cleanup: () => void };
      try {
        streamReq = await fetchStreamWithIdleTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mName)}:streamGenerateContent?alt=sse`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            body: JSON.stringify(makePayload(useZeroThinking)),
          },
          { connectMs, signal }
        );

        if (streamReq.response.status === 400 && useZeroThinking) {
          streamReq.cleanup();
          streamReq = await fetchStreamWithIdleTimeout(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mName)}:streamGenerateContent?alt=sse`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey,
              },
              body: JSON.stringify(makePayload(false)),
            },
            { connectMs, signal }
          );
        }
      } catch (fetchErr: any) {
        if (signal?.aborted) throw fetchErr;
        lastStatus = Number(fetchErr?.status || 504);
        lastMsg = String(fetchErr?.message || "Gemini stream timed out");
        if (lastStatus === 504) break;
        continue;
      }

      const res = streamReq.response;
      if (res.status === 404) {
        streamReq.cleanup();
        lastStatus = 404;
        continue;
      }

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        streamReq.cleanup();
        lastStatus = res.status;
        lastMsg = data?.error?.message || `Gemini HTTP ${res.status}`;
        if (res.status === 401 || res.status === 403 || res.status === 429) {
          const err: any = new Error(lastMsg);
          err.status = res.status;
          throw err;
        }
        continue;
      }

      let fullText = "";
      let usage: Partial<UsageStats> | undefined;
      try {
        await consumeSseLines(
          res.body,
          (dataStr) => {
            if (dataStr === "[DONE]") return;
            try {
              const parsed = JSON.parse(dataStr);
              const chunk = (parsed?.candidates?.[0]?.content?.parts || [])
                .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
                .join("");
              if (chunk) {
                fullText += chunk;
                onDelta(chunk);
              }
              if (parsed?.usageMetadata) {
                usage = {
                  inputTokens: Number(parsed.usageMetadata.promptTokenCount || 0) || undefined,
                  outputTokens: Number(parsed.usageMetadata.candidatesTokenCount || 0) || undefined,
                  totalTokens: Number(parsed.usageMetadata.totalTokenCount || 0) || undefined,
                };
              }
            } catch {}
          },
          streamReq.touch
        );
      } finally {
        streamReq.cleanup();
      }

      if (fullText.trim()) {
        return { text: fullText, model: mName, usage };
      }
      lastStatus = 502;
      lastMsg = `Gemini (${mName}) returned an empty response`;
    }

    const err: any = new Error(lastMsg);
    err.status = lastStatus;
    throw err;
  }

  if (provider === "claude") {
    const activeModel = model || "claude-3-5-haiku-20241022";
    const streamReq = await fetchStreamWithIdleTimeout("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: activeModel,
        max_tokens: resolvedMaxOutputTokens,
        temperature,
        stream: true,
        ...(systemPrompt ? { system: systemPrompt } : {}),
        messages: [{ role: "user", content: prompt }],
      }),
    }, { connectMs, signal });

    const res = streamReq.response;
    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => null);
      streamReq.cleanup();
      const err: any = new Error(data?.error?.message || `Claude HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }

    let fullText = "";
    let inputTokens = 0;
    let outputTokens = 0;
    try {
      await consumeSseLines(
        res.body,
        (dataStr) => {
          if (dataStr === "[DONE]") return;
          try {
            const parsed = JSON.parse(dataStr);
            if (parsed?.type === "message_start" && parsed?.message?.usage?.input_tokens) {
              inputTokens = Number(parsed.message.usage.input_tokens) || 0;
            } else if (parsed?.type === "content_block_delta" && typeof parsed?.delta?.text === "string") {
              fullText += parsed.delta.text;
              onDelta(parsed.delta.text);
            } else if (parsed?.type === "message_delta" && parsed?.usage?.output_tokens) {
              outputTokens = Number(parsed.usage.output_tokens) || 0;
            }
          } catch {}
        },
        streamReq.touch
      );
    } finally {
      streamReq.cleanup();
    }

    if (!fullText.trim()) {
      const err: any = new Error("Claude returned an empty response");
      err.status = 502;
      throw err;
    }
    return {
      text: fullText,
      model: activeModel,
      usage: inputTokens || outputTokens ? { inputTokens, outputTokens } : undefined,
    };
  }

  // OpenAI-compatible streaming (groq, openrouter, openai)
  const endpoint =
    provider === "groq"
      ? "https://api.groq.com/openai/v1/chat/completions"
      : provider === "openrouter"
        ? "https://openrouter.ai/api/v1/chat/completions"
        : "https://api.openai.com/v1/chat/completions";

  const activeModel =
    model || (provider === "groq" ? "llama-3.3-70b-versatile" : provider === "openrouter" ? "deepseek/deepseek-chat" : "gpt-4o-mini");

  const messages: Array<{ role: string; content: string }> = [];
  if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
  messages.push({ role: "user", content: prompt });

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === "openrouter") {
    headers["HTTP-Referer"] = "https://dishapyq.online";
    headers["X-Title"] = "Disha PYQ";
  }

  const streamReq = await fetchStreamWithIdleTimeout(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: activeModel,
      messages,
      temperature,
      max_tokens: resolvedMaxOutputTokens,
      stream: true,
      ...(provider === "openai" || provider === "groq" ? { stream_options: { include_usage: true } } : {}),
    }),
  }, { connectMs, signal });

  const res = streamReq.response;
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null);
    streamReq.cleanup();
    const parsedErrStatus = Number(data?.error?.code || res.status || 502);
    const err: any = new Error(data?.error?.message || `${provider} HTTP ${res.status}`);
    err.status = Number.isFinite(parsedErrStatus) && parsedErrStatus >= 400 ? parsedErrStatus : 502;
    throw err;
  }

  let fullText = "";
  let resolvedModel = activeModel;
  let usage: Partial<UsageStats> | undefined;
  try {
    await consumeSseLines(
      res.body,
      (dataStr) => {
        if (dataStr === "[DONE]") return;
        try {
          const parsed = JSON.parse(dataStr);
          if (parsed?.model) resolvedModel = parsed.model;
          const delta = parsed?.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta.length > 0) {
            fullText += delta;
            onDelta(delta);
          }
          if (parsed?.usage) {
            usage = {
              inputTokens: Number(parsed.usage.prompt_tokens || 0) || undefined,
              outputTokens: Number(parsed.usage.completion_tokens || 0) || undefined,
              totalTokens: Number(parsed.usage.total_tokens || 0) || undefined,
            };
          }
        } catch {}
      },
      streamReq.touch
    );
  } finally {
    streamReq.cleanup();
  }

  if (!fullText.trim()) {
    const err: any = new Error(`${provider} returned an empty response`);
    err.status = 502;
    throw err;
  }
  return { text: fullText, model: resolvedModel, usage };
}

/**
 * YouTube timedtext captions -> timestamped transcript lines.
 * Used by video_notes for non-Gemini providers (OpenAI/Claude/Groq/OpenRouter
 * cannot watch a YouTube URL directly, so they read the transcript instead).
 * Returns "" when the video has no usable caption track.
 */
function decodeXmlText(text: string): string {
  return text
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    });
}

function isSafeYoutubeCaptionUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "youtube.com" || host.endsWith(".youtube.com");
  } catch {
    return false;
  }
}

function pickCaptionTrack(xml: string): { baseUrl: string; lang: string } | null {
  const tagRe = /<captionTrack[^>]*>/g;
  const tracks: { baseUrl: string; lang: string; isAsr: boolean }[] = [];
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(xml)) !== null) {
    const tag = match[0];
    const baseUrlRaw = /baseUrl="([^"]*)"/.exec(tag)?.[1] || "";
    if (!baseUrlRaw) continue;
    const decodedUrl = decodeXmlText(baseUrlRaw);
    if (!isSafeYoutubeCaptionUrl(decodedUrl)) continue;
    const lang = /languageCode="([^"]*)"/.exec(tag)?.[1] || "";
    tracks.push({ baseUrl: decodedUrl, lang, isAsr: /kind="asr"/.test(tag) });
  }
  if (!tracks.length) return null;
  const rank = (t: { lang: string; isAsr: boolean }): number => {
    const code = t.lang.toLowerCase();
    const base = code.startsWith("hi") ? 0 : code.startsWith("en") ? 2 : 4;
    return base + (t.isAsr ? 1 : 0);
  };
  tracks.sort((a, b) => rank(a) - rank(b));
  return tracks[0];
}

function captionClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function json3ToTranscript(data: any): string {
  const events = Array.isArray(data?.events) ? data.events : [];
  const lines: string[] = [];
  let prevText = "";
  for (const ev of events) {
    const segs = Array.isArray(ev?.segs) ? ev.segs : [];
    const text = segs.map((s: any) => (typeof s?.utf8 === "string" ? s.utf8 : "")).join(" ").replace(/\s+/g, " ").trim();
    if (!text || text === prevText) continue;
    prevText = text;
    const startSec = Number(ev?.tStartMs || 0) / 1000;
    lines.push(`[${captionClock(startSec)}] ${text}`);
  }
  return lines.join("\n");
}

const VN_TRANSCRIPT_CACHE_TTL_MS = 5 * 60 * 1000;
const VN_EMPTY_TRANSCRIPT_CACHE_TTL_MS = 30 * 1000;
const VN_TRANSCRIPT_CACHE_MAX = 60;

function pickCaptionTrackFromList(
  tracks: Array<{ baseUrl?: string; languageCode?: string; kind?: string }>
): { baseUrl: string; lang: string } | null {
  const usable = tracks
    .filter((t) => typeof t?.baseUrl === "string" && isSafeYoutubeCaptionUrl(t.baseUrl))
    .map((t) => ({
      baseUrl: String(t.baseUrl),
      lang: String(t.languageCode || ""),
      isAsr: t.kind === "asr",
    }));
  if (!usable.length) return null;
  const rank = (t: { lang: string; isAsr: boolean }): number => {
    const code = t.lang.toLowerCase();
    const base = code.startsWith("hi") ? 0 : code.startsWith("en") ? 2 : 4;
    return base + (t.isAsr ? 1 : 0);
  };
  usable.sort((a, b) => rank(a) - rank(b));
  return usable[0];
}

const VN_DURATION_CACHE_TTL_MS = 10 * 60 * 1000;
const VN_EMPTY_DURATION_CACHE_TTL_MS = 60 * 1000;
const VN_VIDEO_SLICE_SECONDS = 480; // 8-minute slices fit comfortably inside the 128s Edge wall budget.

function cacheDurationSec(videoId: string, durationSec: number): void {
  const safeDur = Number.isFinite(durationSec) && durationSec > 0 ? Math.floor(durationSec) : 0;
  const cache: Map<string, { sec: number; exp: number }> =
    ((globalThis as any).__vnDurationCache ||= new Map());
  if (cache.size >= VN_TRANSCRIPT_CACHE_MAX) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(videoId, {
    sec: safeDur,
    exp: Date.now() + (safeDur > 0 ? VN_DURATION_CACHE_TTL_MS : VN_EMPTY_DURATION_CACHE_TTL_MS),
  });
}

function getCachedDurationSec(videoId: string): number | null {
  const cache: Map<string, { sec: number; exp: number }> | undefined =
    (globalThis as any).__vnDurationCache;
  const hit = cache?.get(videoId);
  if (hit && hit.exp > Date.now()) return hit.sec;
  return null;
}

async function fetchYoutubePlayerInfo(videoId: string): Promise<{ durationSec: number; captionUrl: string | null }> {
  try {
    const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "com.google.android.youtube/19.29.37 (Linux; U; Android 13) gzip",
      },
      body: JSON.stringify({
        videoId,
        context: {
          client: {
            clientName: "ANDROID",
            clientVersion: "19.29.37",
            androidSdkVersion: 33,
            hl: "hi",
            gl: "IN",
          },
        },
      }),
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) {
      console.warn(`[video_notes] innertube player HTTP ${res.status} for ${videoId}`);
      return { durationSec: 0, captionUrl: null };
    }
    const data = await res.json().catch(() => null) as any;
    const rawLen = Number(data?.videoDetails?.lengthSeconds || 0);
    const durationSec = Number.isFinite(rawLen) && rawLen > 0 ? Math.floor(rawLen) : 0;
    const tracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
    const captionUrl = Array.isArray(tracks) ? pickCaptionTrackFromList(tracks)?.baseUrl || null : null;
    if (durationSec > 0) cacheDurationSec(videoId, durationSec);
    return { durationSec, captionUrl };
  } catch (err: any) {
    console.warn(`[video_notes] innertube player error for ${videoId}:`, String(err?.message || err));
    return { durationSec: 0, captionUrl: null };
  }
}

async function fetchWatchPageInfo(videoId: string): Promise<{ durationSec: number; captionUrl: string | null }> {
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "hi-IN,hi;q=0.9,en-US;q=0.8,en;q=0.7",
      },
      signal: AbortSignal.timeout(7_000),
    });
    if (!res.ok) {
      console.warn(`[video_notes] watch page fallback HTTP ${res.status} for ${videoId}`);
      return { durationSec: 0, captionUrl: null };
    }
    const html = await res.text();
    let durationSec = 0;
    const vdLenMatch = /"videoDetails"\s*:\s*\{[\s\S]{0,1200}?"lengthSeconds"\s*:\s*"(\d+)"/.exec(html);
    const approxMatch = !vdLenMatch ? /"approxDurationMs"\s*:\s*"(\d+)"/.exec(html) : null;
    if (vdLenMatch?.[1]) {
      const parsedLen = Number(vdLenMatch[1]);
      if (Number.isFinite(parsedLen) && parsedLen > 0) durationSec = Math.floor(parsedLen);
    } else if (approxMatch?.[1]) {
      const parsedMs = Number(approxMatch[1]);
      if (Number.isFinite(parsedMs) && parsedMs > 0) durationSec = Math.floor(parsedMs / 1000);
    }
    if (durationSec > 16 * 3600) durationSec = 0;
    if (durationSec > 0) cacheDurationSec(videoId, durationSec);
    let captionUrl: string | null = null;
    const match = /"captionTracks"\s*:\s*(\[[\s\S]*?\])\s*,\s*"(?:audioTracks|translationLanguages|defaultAudioTrackIndex)"/.exec(html);
    if (match?.[1]) {
      try {
        const parsed = JSON.parse(match[1]) as Array<{ baseUrl?: string; languageCode?: string; kind?: string }>;
        if (Array.isArray(parsed)) {
          captionUrl = pickCaptionTrackFromList(parsed)?.baseUrl || null;
        }
      } catch {}
    }
    return { durationSec, captionUrl };
  } catch (err: any) {
    console.warn(`[video_notes] watch page fallback failed for ${videoId}:`, String(err?.message || err));
    return { durationSec: 0, captionUrl: null };
  }
}

async function fetchVideoTranscriptAndDuration(
  videoId: string,
  options?: { needDuration?: boolean }
): Promise<{ transcript: string; durationSec: number }> {
  const needDuration = options?.needDuration !== false;
  const cache: Map<string, { text: string; exp: number }> =
    ((globalThis as any).__vnTranscriptCache ||= new Map());
  const hit = cache.get(videoId);
  const cachedDur = getCachedDurationSec(videoId);
  if (hit && hit.exp > Date.now()) {
    if (!needDuration || hit.text.trim() || cachedDur !== null) {
      return { transcript: hit.text, durationSec: cachedDur || 0 };
    }
  }
  const cacheSet = (text: string, ttlMs: number) => {
    if (cache.size >= VN_TRANSCRIPT_CACHE_MAX) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }
    cache.set(videoId, { text, exp: Date.now() + ttlMs });
  };
  let knownDurationSec = cachedDur || 0;
  try {
    let baseUrl: string | null = null;
    try {
      const listRes = await fetch(`https://www.youtube.com/api/timedtext?v=${encodeURIComponent(videoId)}&type=list`, {
        headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36" },
        signal: AbortSignal.timeout(5_000),
      });
      if (listRes.ok) {
        const xml = await listRes.text();
        baseUrl = pickCaptionTrack(xml)?.baseUrl || null;
      } else {
        console.warn(`[video_notes] timedtext list HTTP ${listRes.status} for ${videoId}`);
      }
    } catch (err: any) {
      console.warn(`[video_notes] timedtext list error for ${videoId}:`, String(err?.message || err));
    }

    if (!baseUrl || (needDuration && knownDurationSec === 0)) {
      const playerInfo = await fetchYoutubePlayerInfo(videoId);
      if (playerInfo.durationSec > 0 && playerInfo.durationSec <= 16 * 3600) {
        knownDurationSec = playerInfo.durationSec;
      }
      if (!baseUrl && playerInfo.captionUrl) baseUrl = playerInfo.captionUrl;
    }

    if (!baseUrl || (needDuration && knownDurationSec === 0)) {
      const watchInfo = await fetchWatchPageInfo(videoId);
      if (watchInfo.durationSec > 0 && watchInfo.durationSec <= 16 * 3600) {
        knownDurationSec = watchInfo.durationSec;
      }
      if (!baseUrl && watchInfo.captionUrl) baseUrl = watchInfo.captionUrl;
    }

    if (needDuration && knownDurationSec === 0) {
      cacheDurationSec(videoId, 0);
    }

    if (!baseUrl) {
      cacheSet("", VN_EMPTY_TRANSCRIPT_CACHE_TTL_MS);
      return { transcript: "", durationSec: knownDurationSec };
    }
    const trackUrl = `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}fmt=json3`;
    const trackRes = await fetch(trackUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36" },
      signal: AbortSignal.timeout(12_000),
    });
    if (!trackRes.ok) {
      console.warn(`[video_notes] timedtext track HTTP ${trackRes.status} for ${videoId}`);
      cacheSet("", VN_EMPTY_TRANSCRIPT_CACHE_TTL_MS);
      return { transcript: "", durationSec: knownDurationSec };
    }
    const json = await trackRes.json().catch(() => null);
    // Keep the FULL transcript (no 2-hour / 120k-char cut!) so chunked mode
    // handles arbitrarily long marathon lectures end to end.
    const finalTranscript = json3ToTranscript(json);
    if (finalTranscript.trim()) {
      cacheSet(finalTranscript, VN_TRANSCRIPT_CACHE_TTL_MS);
    } else {
      cacheSet("", VN_EMPTY_TRANSCRIPT_CACHE_TTL_MS);
    }
    return { transcript: finalTranscript, durationSec: knownDurationSec };
  } catch (err: any) {
    console.warn(`[video_notes] fetchVideoTranscript error for ${videoId}:`, String(err?.message || err));
    return { transcript: "", durationSec: knownDurationSec };
  }
}

async function fetchVideoTranscript(videoId: string): Promise<string> {
  const { transcript } = await fetchVideoTranscriptAndDuration(videoId, { needDuration: false });
  return transcript;
}

/**
 * Splits a timestamped transcript into fixed-size time chunks (default
 * 10 minutes). Live-verified 2026-12-15: a single synchronous generation
 * for a whole lecture exceeds the Edge Function wall-clock limit
 * (HTTP 546 WORKER_RESOURCE_LIMIT at ~150s), so the client orchestrates
 * one gateway call per chunk and merges the pieces. Segmentation is
 * deterministic (absolute time boundaries), so every chunk call of a
 * generation re-derives the identical split from the same captions.
 */
function splitTranscriptChunks(transcript: string, chunkMinutes = 10): string[] {
  if (!transcript.trim()) return [];
  const chunkSec = Math.max(60, chunkMinutes * 60);
  const buckets = new Map<number, string[]>();
  let fallbackBucket: string[] = [];
  for (const line of transcript.split("\n")) {
    const m = /^\[(\d+):(\d{2})\]/.exec(line);
    if (!m) {
      fallbackBucket.push(line);
      continue;
    }
    if (fallbackBucket.length) {
      const b = -1;
      if (!buckets.has(b)) buckets.set(b, []);
      buckets.get(b)!.push(...fallbackBucket);
      fallbackBucket = [];
    }
    const sec = Number(m[1]) * 60 + Number(m[2]);
    const idx = Math.floor(sec / chunkSec);
    if (!buckets.has(idx)) buckets.set(idx, []);
    buckets.get(idx)!.push(line);
  }
  if (fallbackBucket.length) {
    const b = -1;
    if (!buckets.has(b)) buckets.set(b, []);
    buckets.get(b)!.push(...fallbackBucket);
  }
  return [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([, lines]) => lines.join("\n")).filter((c) => c.trim());
}

/** Deterministically splits a single chunk transcript into non-overlapping proportional sub-parts when auto-halving. */
function sliceChunkSubPart(chunkText: string, subIndex: number, subTotal: number): string {
  if (subTotal <= 1) return chunkText;
  const safeIdx = Math.min(subTotal - 1, Math.max(0, subIndex));
  const lines = chunkText.split("\n").filter((l) => l.trim());
  if (lines.length >= subTotal) {
    const start = Math.floor((safeIdx * lines.length) / subTotal);
    const end = Math.floor(((safeIdx + 1) * lines.length) / subTotal);
    const sliced = lines.slice(start, end).join("\n");
    if (sliced.trim()) return sliced;
  }
  // Fallback for very few very long lines: split by word count proportionally.
  const words = chunkText.split(/\s+/).filter(Boolean);
  if (words.length >= subTotal * 2) {
    const start = Math.floor((safeIdx * words.length) / subTotal);
    const end = Math.floor(((safeIdx + 1) * words.length) / subTotal);
    const sliced = words.slice(start, end).join(" ");
    if (sliced.trim()) return sliced;
  }
  return chunkText;
}

function videoIdFromAnyUrl(raw: string): string {
  const vParam = /[?&]v=([A-Za-z0-9_-]{11})/.exec(raw)?.[1];
  if (vParam) return vParam;
  const shortMatch = /youtu\.be\/([A-Za-z0-9_-]{11})/.exec(raw)?.[1];
  if (shortMatch) return shortMatch;
  return /\/(?:shorts|live|embed|v|e)\/([A-Za-z0-9_-]{11})/.exec(raw)?.[1] || "";
}

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceKey) {
    return json({ error: "Server configuration missing" }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const action = String(body?.action || "chat").trim();

  // Shared fast key-pool loader with parallel PostgREST reads + stale-while-revalidate caching
  const fetchKeyPoolFresh = async () => {
    const startedAt = Date.now();
    return await withSoftTimeout(
      (async () => {
        const dbUrl = Deno.env.get("SUPABASE_DB_URL") || "";
        if (dbUrl) {
          try {
            const pgMod: any = await import("jsr:@db/postgres");
            const client: any = new pgMod.Client(dbUrl);
            try {
              await client.connect();
              const [keysRes, rotRes] = await Promise.all([
                client.queryObject("select * from public.admin_ai_keys where enabled = true order by priority asc"),
                client
                  .queryObject("select policy, rr_index from public.admin_ai_rotation_settings where id = 'default' limit 1")
                  .catch((e: any) => {
                    console.log("[ai-gateway] rotation settings pg error", String(e?.message || e));
                    return { rows: [] };
                  }),
              ]);
              const keysData = await Promise.all((keysRes.rows || []).map((row: any) => decryptKeyRow(row)));
              const rot = rotRes?.rows?.[0] || null;
              console.log("[ai-gateway] key pool", `pg fetched ${keysData.length} ms ${Date.now() - startedAt}`);
              return { keys: keysData, rot };
            } finally {
              try { await client.end(); } catch {}
            }
          } catch (e: any) {
            console.log("[ai-gateway] key pool", `pg failed ${String(e?.name || "")} ${String(e?.message || e)} - falling back to PostgREST`);
          }
        }
        try {
          const base = supabaseUrl.replace(/\/$/, "");
          const headers: Record<string, string> = {
            apikey: serviceKey,
            Accept: "application/json",
            "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36",
          };
          if (serviceKey.startsWith("eyJ")) headers.Authorization = `Bearer ${serviceKey}`;
          const keysUrl = `${base}/rest/v1/admin_ai_keys?select=*&enabled=eq.true&order=priority.asc`;
          const rotUrl = `${base}/rest/v1/admin_ai_rotation_settings?select=policy,rr_index&id=eq.default`;

          // Fetch keys AND rotation policy in parallel instead of serially
          const [keysRes, rotRes] = await Promise.all([
            fetch(keysUrl, { headers, signal: AbortSignal.timeout(4_500) }).catch(() => null),
            fetch(rotUrl, { headers, signal: AbortSignal.timeout(2_500) }).catch(() => null),
          ]);

          let keysData: any = null;
          if (keysRes && keysRes.ok) {
            keysData = await keysRes.json().catch(() => null);
          } else {
            try {
              const r2 = await fetch(keysUrl, {
                headers: { ...headers, Authorization: `Bearer ${serviceKey}` },
                signal: AbortSignal.timeout(4_500),
              });
              if (r2.ok) keysData = await r2.json().catch(() => null);
            } catch {}
          }
          if (!Array.isArray(keysData)) return null;
          const decryptedKeys = await Promise.all(keysData.map((row: any) => decryptKeyRow(row)));

          let rot: any = null;
          if (rotRes && rotRes.ok) {
            const rotData = await rotRes.json().catch(() => null);
            rot = Array.isArray(rotData) ? rotData[0] || null : null;
          }
          console.log("[ai-gateway] key pool", `rest fetched ${decryptedKeys.length} ms ${Date.now() - startedAt}`);
          return { keys: decryptedKeys, rot };
        } catch (e: any) {
          console.log("[ai-gateway] key pool", `error ${String(e?.name || "")} ${String(e?.message || e)} ms ${Date.now() - startedAt}`);
          return null;
        }
      })(),
      6_500,
      null
    );
  };

  const getKeyPoolFast = async (nowMs: number) => {
    if (cachedKeyPool) {
      const age = nowMs - cachedKeyPool.fetchedAt;
      if (age < KEY_POOL_CACHE_TTL_MS) {
        return cachedKeyPool;
      }
      // Stale-while-revalidate: serve cached pool instantly (0ms) and refresh silently in background
      if (!keyPoolRefreshInFlight) {
        keyPoolRefreshInFlight = fetchKeyPoolFresh()
          .then((res) => {
            if (res && Array.isArray(res.keys) && res.keys.length > 0) {
              cachedKeyPool = {
                keys: res.keys,
                policy: String(res.rot?.policy || "priority_failover"),
                rrIndex: Number(res.rot?.rr_index || 0) || 0,
                fetchedAt: Date.now(),
              };
            }
          })
          .finally(() => {
            keyPoolRefreshInFlight = null;
          });
      }
      return cachedKeyPool;
    }

    if (emptyPoolFetchedAt > 0 && nowMs - emptyPoolFetchedAt < EMPTY_POOL_CACHE_TTL_MS) {
      return null;
    }

    if (!keyPoolRefreshInFlight) {
      keyPoolRefreshInFlight = fetchKeyPoolFresh()
        .then((res) => {
          if (res && Array.isArray(res.keys) && res.keys.length > 0) {
            emptyPoolFetchedAt = 0;
            cachedKeyPool = {
              keys: res.keys,
              policy: String(res.rot?.policy || "priority_failover"),
              rrIndex: Number(res.rot?.rr_index || 0) || 0,
              fetchedAt: Date.now(),
            };
            return cachedKeyPool;
          }
          if (res && Array.isArray(res.keys) && res.keys.length === 0) {
            emptyPoolFetchedAt = Date.now();
          }
          return null;
        })
        .finally(() => {
          keyPoolRefreshInFlight = null;
        });
    }
    const loaded = await keyPoolRefreshInFlight;
    if (loaded) return loaded;
    if (emptyPoolFetchedAt > 0) return cachedKeyPool;
    const retry = await fetchKeyPoolFresh();
    if (retry && Array.isArray(retry.keys) && retry.keys.length > 0) {
      emptyPoolFetchedAt = 0;
      cachedKeyPool = {
        keys: retry.keys,
        policy: String(retry.rot?.policy || "priority_failover"),
        rrIndex: Number(retry.rot?.rr_index || 0) || 0,
        fetchedAt: Date.now(),
      };
      return cachedKeyPool;
    }
    if (retry && Array.isArray(retry.keys) && retry.keys.length === 0) {
      emptyPoolFetchedAt = Date.now();
    }
    return cachedKeyPool;
  };

  // ---- Zero-cost warmup endpoint invoked when student opens Disha AI ----
  if (action === "ping") {
    const isWarm = Boolean(cachedKeyPool && Date.now() - cachedKeyPool.fetchedAt < KEY_POOL_CACHE_TTL_MS);
    if (!isWarm) {
      void getKeyPoolFast(Date.now()).catch(() => {});
    }
    return json({ ok: true, warm: isWarm }, 200);
  }

  // ---- Student (Signed-in or Guest) / Admin AI Chat Proxy (never exposes keys) ----
  if (action === "chat") {
    const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    const apiKeyHeader = (req.headers.get("apikey") || "").trim();
    if (!token && !apiKeyHeader) {
      return json({ error: "Authentication required for AI chat" }, 401);
    }

    const nowMs = Date.now();
    // Kick off AI key-pool lookup immediately so it runs in parallel with auth, rate-limit, and quota checks!
    const keyPoolPromise = getKeyPoolFast(nowMs);

    let rateLimitKey = "";
    let rateLimitMax = GUEST_CHAT_MAX_REQ;
    let chatUser: any = null;

    // Identify signed-in Supabase user when a JWT bearer token is provided;
    // otherwise allow Guest / unauthenticated student chat with stricter IP rate limiting.
    if (token && token.split(".").length === 3) {
      try {
        const { data: chatAuthData, error: chatAuthErr } = await withSoftTimeout(
          adminClient.auth.getUser(token),
          3_000,
          { data: { user: null }, error: new Error("Auth check timed out") } as any
        );
        const userObj = chatAuthData?.user;
        if (!chatAuthErr && userObj && !userObj.is_anonymous) {
          chatUser = userObj;
          rateLimitKey = `user:${userObj.id}`;
          rateLimitMax = CHAT_MAX_REQ;
        }
      } catch {
        // Fallback to guest rate-limit key if JWT verification fails or token expired
      }
    }

    if (!rateLimitKey) {
      const ip = getClientIp(req);
      const clientIp = ip === "unknown" ? "guest" : ip;
      rateLimitKey = `guest:${clientIp}`;
      rateLimitMax = GUEST_CHAT_MAX_REQ;
    }

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const systemPrompt = typeof body.systemPrompt === "string" ? body.systemPrompt.trim() : "";
    const temperature = typeof body.temperature === "number" && Number.isFinite(body.temperature)
      ? Math.min(1.5, Math.max(0, body.temperature))
      : 0.2;
    const jsonMode = Boolean(body.jsonMode);
    const wantsStream = Boolean(body.stream) && !jsonMode;
    const queryType = typeof body.queryType === "string" && body.queryType.trim() ? body.queryType.trim().slice(0, 40) : "doubt";
    const purpose = typeof body.purpose === "string" ? body.purpose.trim() : "";
    const maxAllowedTokens = chatUser ? 8192 : 1024;
    const requestedMaxTokens =
      typeof body.maxOutputTokens === "number" && Number.isFinite(body.maxOutputTokens)
        ? Math.min(maxAllowedTokens, Math.max(256, Math.round(body.maxOutputTokens)))
        : wantsStream
          ? Math.min(2048, maxAllowedTokens)
          : chatUser
            ? undefined
            : 1024;

    if (!prompt || prompt.length > (chatUser ? 16000 : 4000)) {
      return json({ error: `Prompt must be between 1 and ${chatUser ? 16000 : 4000} characters` }, 400);
    }
    if (systemPrompt.length > (chatUser ? 8000 : 2000)) {
      return json({ error: "System prompt exceeds allowed length" }, 400);
    }

    // Run rate limit check AND signed-in quota check in parallel (saving a full DB round-trip before streaming)
    let isVerifiedAdminPing = false;
    if (chatUser && purpose === "admin_ping") {
      try {
        const adminCheck = await isAuthorizedAdmin(adminClient, req);
        isVerifiedAdminPing = Boolean(adminCheck?.ok);
      } catch {
        isVerifiedAdminPing = false;
      }
    }

    const rateLimitPromise = checkDistributedRateLimit(adminClient, {
      key: `fn:ai-gateway:${rateLimitKey}`,
      limit: rateLimitMax,
      windowMs: CHAT_WINDOW_MS,
      fallbackMap: chatHits,
    });

    const istDateKey = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const guestDailyLimitPromise = !chatUser
      ? checkDistributedRateLimit(adminClient, {
          key: `fn:ai-gateway:guest-daily:${rateLimitKey}:${istDateKey}`,
          limit: GUEST_CHAT_DAILY_MAX_REQ,
          windowMs: GUEST_CHAT_DAILY_WINDOW_MS,
          fallbackMap: guestDailyHits,
        })
      : Promise.resolve({ allowed: true });

    const idemKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
    let quotaConsumed = false;
    const refundConsumedQuota = () => {
      if (!quotaConsumed || !chatUser?.id) return;
      quotaConsumed = false;
      void adminClient
        .rpc("refund_feature_quota", {
          p_user_id: chatUser.id,
          p_feature_key: "ai_tutor",
          p_amount: 1,
          p_idempotency_key: idemKey || null,
        })
        .then(() => {}, () => {});
    };

    const quotaPromise = (async () => {
      if (!chatUser || isVerifiedAdminPing) return null;
      try {
        const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || apiKeyHeader;
        if (!anonKey) return null;
        const userClient = createClient(supabaseUrl, anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: `Bearer ${token}` } },
        });
        const { data: quotaData, error: quotaErr } = await withSoftTimeout(
          userClient.rpc("consume_feature_quota", {
            p_feature_key: "ai_tutor",
            p_amount: 1,
            p_idempotency_key: idemKey || null,
          }),
          2_500,
          { data: null, error: new Error("Quota check timed out") } as any
        );
        if (!quotaErr && quotaData) {
          if (quotaData.allowed === false) {
            return quotaData;
          }
          if (quotaData.consumed > 0 && !quotaData.idempotent_replay) {
            quotaConsumed = true;
          }
        }
      } catch {
        // Non-fatal fallback if RPC is temporarily unreachable
      }
      return null;
    })();

    const [chatLimit, guestDailyLimit, deniedQuota, poolObj] = await Promise.all([
      rateLimitPromise,
      guestDailyLimitPromise,
      quotaPromise,
      keyPoolPromise,
    ]);

    if (!chatLimit.allowed) {
      refundConsumedQuota();
      return json({ error: "Too many AI requests. Please wait a minute and retry." }, 429);
    }
    if (!guestDailyLimit.allowed) {
      return json(
        {
          code: "GUEST_DAILY_LIMIT_EXCEEDED",
          error: "Aaj ki guest AI chat limit poori ho gayi hai. Free daily quota ke liye login karein.",
        },
        429
      );
    }
    if (deniedQuota) {
      const reason = String(deniedQuota.reason || "quota_exceeded");
      const status = reason.includes("limit_exceeded") ? 429 : 403;
      return json(
        {
          code: reason,
          error: deniedQuota.message || "Disha AI Tutor quota limit reached.",
        },
        status
      );
    }

    const keys: any[] | null = poolObj?.keys || null;
    const rotPolicy = String(poolObj?.policy || "priority_failover");
    const rotRrIndex = Number(poolObj?.rrIndex || 0) || 0;

    // Exclude local-only cliproxy entries (cloud Edge Function cannot reach localhost).
    // Allow auth_failed keys to recover once their cooldown_until window expires
    // (a transient 403 should not permanently disable a valid key until manual reset).
    const nonAuthFailedKeys = (keys || []).filter(
      (k: any) =>
        k.api_key &&
        k.provider !== "cliproxy" &&
        (k.status !== "auth_failed" ||
          (k.cooldown_until && new Date(k.cooldown_until).getTime() <= nowMs))
    );
    const activePool = nonAuthFailedKeys.filter(
      (k: any) => !k.cooldown_until || new Date(k.cooldown_until).getTime() <= nowMs
    );

    if (rotPolicy === "round_robin" && activePool.length > 1) {
      const startIdx = (rotRrIndex + localRrOffset) % activePool.length;
      localRrOffset = (localRrOffset + 1) % activePool.length;
      // Persist round-robin index asynchronously so Postgres row locks never block student AI chat
      void adminClient
        .rpc("advance_ai_round_robin", { p_pool_size: activePool.length })
        .then(() => {}, () => {});
      const rotated = [...activePool.slice(startIdx), ...activePool.slice(0, startIdx)];
      activePool.splice(0, activePool.length, ...rotated);
    } else if (activePool.length > 1) {
      // Break priority ties in favor of faster direct providers so students don't wait 14s on slower gateways,
      // and prefer healthy ("available") keys ahead of recovering keys at the same priority/provider.
      activePool.sort((a: any, b: any) => {
        const pDiff = Number(a.priority ?? 99) - Number(b.priority ?? 99);
        if (pDiff !== 0) return pDiff;
        const speedDiff = (PROVIDER_SPEED_RANK[a.provider] ?? 9) - (PROVIDER_SPEED_RANK[b.provider] ?? 9);
        if (speedDiff !== 0) return speedDiff;
        const aHealthy = a.status === "available" ? 0 : 1;
        const bHealthy = b.status === "available" ? 0 : 1;
        return aHealthy - bHealthy;
      });
    }

    // If enabled non-auth-failed keys exist but all are temporarily in cooldown,
    // still try the soonest-recovering key instead of falsely returning SERVER_AI_NOT_CONFIGURED.
    if (activePool.length === 0 && nonAuthFailedKeys.length > 0) {
      const sortedCooldown = [...nonAuthFailedKeys].sort(
        (a: any, b: any) => new Date(a.cooldown_until || 0).getTime() - new Date(b.cooldown_until || 0).getTime()
      );
      activePool.push(...sortedCooldown);
    }

    // Fallback to env GEMINI_API_KEY if no keys exist in vault
    const envGemini = (Deno.env.get("GEMINI_API_KEY") || "").trim();
    if (activePool.length === 0 && envGemini) {
      activePool.push({
        id: "env-gemini-fallback",
        provider: "gemini",
        api_key: envGemini,
        model: "gemini-flash-lite-latest",
        _ephemeral: true,
      });
    }

    if (activePool.length === 0) {
      refundConsumedQuota();
      return json({
        code: "SERVER_AI_NOT_CONFIGURED",
        error: "No active AI API key configured in Admin AI Pool.",
      }, 503);
    }

    const telemetryUserId = chatUser?.id || "anonymous";
    const telemetryUserName =
      String(chatUser?.user_metadata?.full_name || chatUser?.user_metadata?.name || chatUser?.email?.split("@")?.[0] || "Student").slice(0, 60);

    const markCandidateSuccess = (candidate: any) => {
      if (!candidate._ephemeral) {
        const cachedCandidate = cachedKeyPool?.keys?.find((k: any) => k.id === candidate.id);
        if (cachedCandidate) {
          cachedCandidate.status = "available";
          cachedCandidate.cooldown_until = null;
          cachedCandidate.last_error = null;
          cachedCandidate.request_count = (Number(cachedCandidate.request_count) || 0) + 1;
        }
        void adminClient
          .rpc("increment_ai_key_request_count", { p_key_id: candidate.id })
          .then(
            (res: any) => {
              if (res?.error) {
                console.warn("[ai-gateway] increment_ai_key_request_count failed:", res.error.message);
              }
            },
            (err: any) => {
              console.warn("[ai-gateway] increment_ai_key_request_count rejected:", err?.message || err);
            }
          );
      }
    };

    const hasAlternateKey = nonAuthFailedKeys.length > 1;
    const markCandidateFailure = (candidate: any, err: any) => {
      const statusCode = Number(err?.status || 500);
      if (!candidate._ephemeral) {
        let nextStatus = hasAlternateKey ? "temporarily_unavailable" : "available";
        // 120s (not 30s): during an upstream outage the old 30s cooldown made
        // every subsequent request re-pay the dead candidate's full timeout
        // before the healthy key could answer, cascading into 30s errors.
        let cooldownMs = hasAlternateKey ? 120_000 : 0;
        if (statusCode === 429) {
          nextStatus = "rate_limited";
          cooldownMs = hasAlternateKey ? 120_000 : 10_000;
        } else if (statusCode === 401 || statusCode === 403) {
          nextStatus = "auth_failed";
          cooldownMs = 3_600_000;
        }
        // Reflect the failure in the in-isolate key-pool cache immediately;
        // otherwise requests in the next 30s reuse the stale pool and retry
        // the candidate that just failed.
        const cachedCandidate = cachedKeyPool?.keys?.find((k: any) => k.id === candidate.id);
        if (cachedCandidate) {
          cachedCandidate.status = nextStatus;
          cachedCandidate.cooldown_until = cooldownMs > 0 ? new Date(Date.now() + cooldownMs).toISOString() : null;
          cachedCandidate.last_error = String(err?.message || "Request failed").slice(0, 240);
        }
        void adminClient
          .from("admin_ai_keys")
          .update({
            status: nextStatus,
            cooldown_until: cooldownMs > 0 ? new Date(Date.now() + cooldownMs).toISOString() : null,
            last_error: String(err?.message || "Request failed").slice(0, 240),
            updated_at: new Date().toISOString(),
          })
          .eq("id", candidate.id)
          .then(() => {}, () => {});
      }
    };

    if (wantsStream) {
      const encoder = new TextEncoder();
      const candidateControllers = new Map<number, AbortController>();
      const abortAllExcept = (keepIdx: number | null) => {
        for (const [idx, ctrl] of candidateControllers.entries()) {
          if (keepIdx !== null && idx === keepIdx) continue;
          try {
            ctrl.abort(new Error("Superseded by faster stream"));
          } catch {}
          candidateControllers.delete(idx);
        }
      };

      const stream = new ReadableStream<Uint8Array>({
        cancel() {
          abortAllExcept(null);
        },
        async start(controller) {
          const sendEvent = (payload: Record<string, unknown>) => {
            try {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
            } catch {}
          };
          const sendKeepalive = () => {
            try {
              controller.enqueue(encoder.encode(`: keepalive\n\n`));
            } catch {}
          };
          const keepaliveTimer = setInterval(sendKeepalive, 4_000);
          const stopKeepalive = () => {
            clearInterval(keepaliveTimer);
          };

          const t0 = Date.now();
          let succeeded = false;
          let anyDeltaEmitted = false;
          let lastErrorMsg = "All configured AI keys are currently unavailable or rate-limited.";

          // Hedged streaming: launch the first candidate immediately; if it
          // produces no first token within HEDGE_DELAY_MS (or fails fast),
          // launch the next candidate in parallel. Whichever candidate emits
          // the first delta wins and is the only one forwarded to the client;
          // the loser's stream is aborted immediately to avoid wasted tokens.
          const HEDGE_DELAY_MS = 3_200;
          let committedIdx = -1;
          let firstTokenMs: number | null = null;
          let launchedCount = 0;
          let wakeResolve: (() => void) | null = null;
          const wakeLoop = () => {
            if (wakeResolve) {
              const fn = wakeResolve;
              wakeResolve = null;
              fn();
            }
          };
          const waitForEventOrDelay = (ms: number) =>
            new Promise<void>((resolve) => {
              let done = false;
              const timer = setTimeout(() => {
                if (done) return;
                done = true;
                if (wakeResolve === finish) wakeResolve = null;
                resolve();
              }, Math.max(10, ms));
              const finish = () => {
                if (done) return;
                done = true;
                clearTimeout(timer);
                resolve();
              };
              wakeResolve = finish;
            });

          const runState = activePool.map(() => ({
            settled: false,
            emitted: false,
            result: null as any,
            error: null as any,
          }));
          const runPromises = new Map<number, Promise<void>>();
          const launchTimes: number[] = [];

          const launchCandidate = (idx: number) => {
            const candidate = activePool[idx];
            const hasMoreCandidates = idx < activePool.length - 1;
            const candidateConnectMs = hasMoreCandidates ? 4_000 : 7_000;
            const candCtrl = new AbortController();
            candidateControllers.set(idx, candCtrl);
            launchTimes[idx] = Date.now();
            launchedCount = Math.max(launchedCount, idx + 1);
            const run = (async () => {
              try {
                const result = await callProviderChatStream({
                  provider: candidate.provider,
                  apiKey: candidate.api_key,
                  model: candidate.model,
                  prompt,
                  systemPrompt,
                  temperature,
                  connectMs: candidateConnectMs,
                  maxOutputTokens: requestedMaxTokens,
                  signal: candCtrl.signal,
                  onDelta: (delta) => {
                    if (committedIdx === -1) {
                      committedIdx = idx;
                      firstTokenMs = Date.now() - t0;
                      stopKeepalive();
                      abortAllExcept(idx);
                      wakeLoop();
                    }
                    if (committedIdx !== idx) return;
                    runState[idx].emitted = true;
                    anyDeltaEmitted = true;
                    sendEvent({ type: "delta", text: delta });
                  },
                });
                if (!String(result?.text || "").trim()) {
                  const emptyErr: any = new Error(`${candidate.provider} returned an empty response`);
                  emptyErr.status = 502;
                  throw emptyErr;
                }
                runState[idx].result = result;
              } catch (err: any) {
                runState[idx].error = err;
                // Only penalise candidates that were never beaten by a hedge:
                // a suppressed loser erroring later must not cooldown a
                // healthy-but-slow key.
                if (!candCtrl.signal.aborted && (committedIdx === -1 || committedIdx === idx)) {
                  markCandidateFailure(candidate, err);
                }
              } finally {
                candidateControllers.delete(idx);
                runState[idx].settled = true;
                wakeLoop();
              }
            })();
            runPromises.set(idx, run);
          };

          try {
            launchCandidate(0);
            let nextToLaunch = 1;
            while (true) {
              if (committedIdx !== -1) {
                const winnerIdx = committedIdx;
                const winner = activePool[winnerIdx];
                await runPromises.get(winnerIdx);
                if (runState[winnerIdx].error) {
                  lastErrorMsg = String(runState[winnerIdx].error?.message || lastErrorMsg);
                  break;
                }
                const result = runState[winnerIdx].result;
                if (!result) break;
                markCandidateSuccess(winner);
                const latencyMs = Date.now() - t0;
                const usage = normalizeUsage(result.usage, prompt, systemPrompt, result.text);
                const serverTelemetryLogged = await withSoftTimeout(
                  recordServerTelemetry(adminClient, {
                    userId: telemetryUserId,
                    userName: telemetryUserName,
                    provider: winner.provider,
                    model: result.model,
                    queryType,
                    prompt,
                    responseText: result.text,
                    usage,
                    latencyMs,
                    status: "success",
                    firstTokenMs,
                    attempts: launchedCount,
                  }),
                  1_200,
                  false
                );
                sendEvent({
                  type: "done",
                  text: result.text,
                  model: result.model,
                  provider: winner.provider,
                  usage,
                  serverTelemetryLogged,
                  firstTokenMs,
                  attempts: launchedCount,
                });
                succeeded = true;
                break;
              }
              const launchedIdxs = Array.from(runPromises.keys());
              const allLaunchedSettled = launchedIdxs.every((i) => runState[i].settled);
              if (allLaunchedSettled && nextToLaunch >= activePool.length) {
                for (const i of launchedIdxs) {
                  if (runState[i].error) {
                    lastErrorMsg = String(runState[i].error?.message || lastErrorMsg);
                  }
                }
                break;
              }
              if (nextToLaunch < activePool.length) {
                const elapsedSinceLast = Date.now() - (launchTimes[nextToLaunch - 1] || t0);
                if (allLaunchedSettled || elapsedSinceLast >= HEDGE_DELAY_MS) {
                  launchCandidate(nextToLaunch);
                  nextToLaunch++;
                  continue;
                }
                await waitForEventOrDelay(HEDGE_DELAY_MS - elapsedSinceLast);
                continue;
              }
              await waitForEventOrDelay(250);
            }

            // Fast non-streaming fallback inside the same request if streaming stalled before first token.
            // Skip candidates that already failed with deterministic auth/rate-limit errors (401/403/429).
            if (!succeeded && !anyDeltaEmitted && Date.now() - t0 < 18_000) {
              for (let idx = 0; idx < activePool.length; idx++) {
                const streamErrStatus = Number(runState[idx]?.error?.status || 0);
                if (streamErrStatus === 401 || streamErrStatus === 403 || streamErrStatus === 429) {
                  continue;
                }
                const candidate = activePool[idx];
                const fallbackRemainingMs = 18_000 - (Date.now() - t0);
                if (fallbackRemainingMs < 3_000) break;
                try {
                  const result = await callProviderChat({
                    provider: candidate.provider,
                    apiKey: candidate.api_key,
                    model: candidate.model,
                    prompt,
                    systemPrompt,
                    temperature,
                    jsonMode: false,
                    maxOutputTokens: requestedMaxTokens,
                    timeoutMs: Math.min(8_000, fallbackRemainingMs),
                  });
                  if (String(result?.text || "").trim()) {
                    stopKeepalive();
                    markCandidateSuccess(candidate);
                    const latencyMs = Date.now() - t0;
                    const usage = normalizeUsage(result.usage, prompt, systemPrompt, result.text);
                    const serverTelemetryLogged = await recordServerTelemetry(adminClient, {
                      userId: telemetryUserId,
                      userName: telemetryUserName,
                      provider: candidate.provider,
                      model: result.model,
                      queryType,
                      prompt,
                      responseText: result.text,
                      usage,
                      latencyMs,
                      status: "success",
                      firstTokenMs: null,
                      attempts: launchedCount,
                    });
                    sendEvent({ type: "delta", text: result.text });
                    sendEvent({
                      type: "done",
                      text: result.text,
                      model: result.model,
                      provider: candidate.provider,
                      usage,
                      serverTelemetryLogged,
                      firstTokenMs: null,
                      attempts: launchedCount,
                    });
                    succeeded = true;
                    break;
                  }
                } catch (fallbackErr: any) {
                  lastErrorMsg = String(fallbackErr?.message || lastErrorMsg);
                  markCandidateFailure(candidate, fallbackErr);
                }
              }
            }

            if (!succeeded) {
              refundConsumedQuota();
              const latencyMs = Date.now() - t0;
              const usage = normalizeUsage(undefined, prompt, systemPrompt, "");
              const serverTelemetryLogged = await recordServerTelemetry(adminClient, {
                userId: telemetryUserId,
                userName: telemetryUserName,
                provider: activePool[0]?.provider || "gemini",
                model: activePool[0]?.model || "gemini-flash-lite-latest",
                queryType,
                prompt,
                responseText: "",
                usage,
                latencyMs,
                status: "error",
                errorMessage: lastErrorMsg,
                firstTokenMs,
                attempts: launchedCount,
              });
              sendEvent({ type: "error", error: lastErrorMsg, serverTelemetryLogged });
            }
          } finally {
            abortAllExcept(null);
            stopKeepalive();
            controller.close();
          }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          ...cors,
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
        },
      });
    }

    const t0 = Date.now();
    let nonStreamAttempts = 0;
    const attemptNonStream = async (candidate: any, timeoutOverride?: number) => {
      nonStreamAttempts++;
      const result = await callProviderChat({
        provider: candidate.provider,
        apiKey: candidate.api_key,
        model: candidate.model,
        prompt,
        systemPrompt,
        temperature,
        jsonMode,
        ...(requestedMaxTokens ? { maxOutputTokens: requestedMaxTokens } : {}),
        timeoutMs: timeoutOverride,
      });

      if (!String(result?.text || "").trim()) {
        const emptyErr: any = new Error(`${candidate.provider} returned an empty response`);
        emptyErr.status = 502;
        throw emptyErr;
      }

      markCandidateSuccess(candidate);
      const latencyMs = Date.now() - t0;
      const usage = normalizeUsage(result.usage, prompt, systemPrompt, result.text);
      const serverTelemetryLogged = await recordServerTelemetry(adminClient, {
        userId: telemetryUserId,
        userName: telemetryUserName,
        provider: candidate.provider,
        model: result.model,
        queryType,
        prompt,
        responseText: result.text,
        usage,
        latencyMs,
        status: "success",
        firstTokenMs: null,
        attempts: nonStreamAttempts,
      });

      return json({
        text: result.text,
        model: result.model,
        provider: candidate.provider,
        usage,
        serverTelemetryLogged,
        firstTokenMs: null,
        attempts: nonStreamAttempts,
      }, 200);
    };

    // The whole non-stream pass must finish well inside the client's 30s
    // idle timeout. The previous allocation (12s + 18s default) landed
    // exactly on 30s, so the client aborted at the same instant the server
    // gave up — every such request was logged as a 3000x ms error.
    const nonStreamBudgetMs = jsonMode ? 20_000 : 18_000;
    let lastErrorMsg = "";
    let lastErrorProvider = "";
    let lastErrorModel = "";
    const retryCandidates: any[] = [];
    for (let idx = 0; idx < activePool.length; idx++) {
      const candidate = activePool[idx];
      const remainingMs = nonStreamBudgetMs - (Date.now() - t0);
      if (remainingMs < 3_000) break;
      const hasMoreCandidates = idx < activePool.length - 1;
      const plannedTimeoutMs = hasMoreCandidates ? (jsonMode ? 8_000 : 6_000) : (jsonMode ? 12_000 : 10_000);
      const timeoutOverride = Math.min(plannedTimeoutMs, remainingMs);
      try {
        return await attemptNonStream(candidate, timeoutOverride);
      } catch (err: any) {
        lastErrorMsg = String(err?.message || lastErrorMsg);
        lastErrorProvider = String(candidate.provider || lastErrorProvider);
        lastErrorModel = String(candidate.model || lastErrorModel);
        markCandidateFailure(candidate, err);
        const status = Number(err?.status || 500);
        if (status >= 500 && nonStreamBudgetMs - (Date.now() - t0) >= 6_000) {
          retryCandidates.push(candidate);
        }
      }
    }

    for (const candidate of retryCandidates) {
      const remainingMs = nonStreamBudgetMs - (Date.now() - t0);
      if (remainingMs < 3_000) break;
      try {
        return await attemptNonStream(candidate, Math.min(jsonMode ? 10_000 : 6_000, remainingMs));
      } catch (err: any) {
        lastErrorMsg = String(err?.message || lastErrorMsg);
        lastErrorProvider = String(candidate.provider || lastErrorProvider);
        lastErrorModel = String(candidate.model || lastErrorModel);
      }
    }

    refundConsumedQuota();
    const serverTelemetryLogged = await recordServerTelemetry(adminClient, {
      userId: telemetryUserId,
      userName: telemetryUserName,
      provider: lastErrorProvider || activePool[0]?.provider || "gemini",
      model: lastErrorModel || activePool[0]?.model || "gemini-flash-lite-latest",
      queryType,
      prompt,
      responseText: "",
      usage: normalizeUsage(undefined, prompt, systemPrompt, ""),
      latencyMs: Date.now() - t0,
      status: "error",
      firstTokenMs: null,
      attempts: nonStreamAttempts,
      // Keep the real upstream failure (usually a timeout) in telemetry
      // instead of masking every outage behind the generic message.
      errorMessage: lastErrorMsg || "All configured AI keys are currently unavailable or rate-limited.",
    });

    return json({
      error: lastErrorMsg
        ? `All configured AI keys are currently unavailable or rate-limited. (${lastErrorMsg})`
        : "All configured AI keys are currently unavailable or rate-limited.",
      serverTelemetryLogged,
    }, 502);
  }

  // ---- AI Video Notes (login required; Admin-pool keys, never exposed) ----
  // Pure coin-based model: NO 3 videos/day hard cap. Any logged-in user can
  // generate as many videos as their coin balance covers (earning more coins
  // by watching rewarded ads). Protected by friendly per-minute anti-spam burst
  // limits + server-side coin wallet check (when migration 20261229 is active).
  if (action === "video_notes") {
    const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token || token.split(".").length !== 3) {
      return json({
        code: "LOGIN_REQUIRED",
        error: "Video Notes banane ke liye pehle login karo.",
      }, 401);
    }

    let vnUser: any = null;
    try {
      const { data: vnAuthData, error: vnAuthErr } = await withSoftTimeout(
        adminClient.auth.getUser(token),
        3_500,
        { data: { user: null }, error: new Error("Auth check timed out") } as any
      );
      if (!vnAuthErr && vnAuthData?.user && !vnAuthData.user.is_anonymous) vnUser = vnAuthData.user;
    } catch {}

    if (!vnUser) {
      return json({
        code: "LOGIN_REQUIRED",
        error: "Video Notes banane ke liye pehle login karo.",
      }, 401);
    }

    const vnRateKey = `user:${vnUser.id}`;

    // Modes: "full" = one-shot (native Gemini or transcript fallback),
    // "plan" = report caption chunks or video slices, "chunk" = one caption chunk,
    // "video_slice" = one time-bounded Gemini video slice via videoMetadata.
    const vnMode =
      body.mode === "plan" || body.mode === "chunk" || body.mode === "video_slice"
        ? String(body.mode)
        : "full";
    const vnIsChunkCall = vnMode === "chunk" || vnMode === "video_slice";
    const vnIsPlanCall = vnMode === "plan";

    // Friendly per-minute burst guard (allows immediate retries after an error
    // without falsely blocking legitimate users, while stopping spam floods).
    if (vnIsPlanCall) {
      const planLimit = await checkDistributedRateLimit(adminClient, {
        key: `fn:ai-gateway:video-notes-plan:${vnRateKey}`,
        limit: 20,
        windowMs: CHAT_WINDOW_MS,
        fallbackMap: chatHits,
      });
      if (!planLimit.allowed) {
        return json({ error: "Bahut zyada requests. Thodi der baad dobara try karo." }, 429);
      }
    } else if (vnIsChunkCall) {
      const chunkBurst = await checkDistributedRateLimit(adminClient, {
        key: `fn:ai-gateway:video-notes-chunk:${vnRateKey}`,
        limit: 180,
        windowMs: CHAT_WINDOW_MS,
        fallbackMap: chatHits,
      });
      if (!chunkBurst.allowed) {
        return json({ error: "Bahut zyada video note chunks. Thodi der baad dobara try karo." }, 429);
      }
    } else {
      const fullLimit = await checkDistributedRateLimit(adminClient, {
        key: `fn:ai-gateway:video-notes:${vnRateKey}`,
        limit: 3,
        windowMs: CHAT_WINDOW_MS,
        fallbackMap: chatHits,
      });
      if (!fullLimit.allowed) {
        return json({ error: "Thoda ruko — 1 minute me max 3 attempts ho sakte hain. Dobara try karo." }, 429);
      }
    }

    // Server-side coin wallet check & authoritative charge helper.
    // Closes the chunk-mode free bypass and fail-open wallet bypass.
    let vnChargeRequired = false;
    let vnCoinBalanceAfter: number | null = null;
    const vnVideoIdForCharge = String(body.videoId || "").trim().slice(0, 80);
    const chargeVideoNotesCoin = async (chargeSuffix: string): Promise<{ spent: number; balance: number | null }> => {
      if (!vnChargeRequired) return { spent: 0, balance: vnCoinBalanceAfter };
      try {
        // Use UTC day bucket so retries, auto-halving, or resumes crossing an hour boundary never double-charge.
        const dayBucket = new Date().toISOString().slice(0, 10);
        const refId = `${vnUser.id}:${vnVideoIdForCharge || "video"}:${chargeSuffix}:${dayBucket}`;
        const { data: spendData, error: spendErr } = await adminClient.rpc("service_spend_coin_wallet", {
          p_user_id: vnUser.id,
          p_cost: 1,
          p_video_id: vnVideoIdForCharge || null,
          p_ref_id: refId,
        });
        if (spendErr) {
          console.error("[ai-gateway] service_spend_coin_wallet error:", spendErr.message);
          return { spent: 0, balance: vnCoinBalanceAfter };
        }
        const nextBal = typeof spendData?.balance === "number" ? spendData.balance : vnCoinBalanceAfter;
        vnCoinBalanceAfter = nextBal;
        return {
          spent: typeof spendData?.spent === "number" ? spendData.spent : 0,
          balance: nextBal,
        };
      } catch (err) {
        console.error("[ai-gateway] coin charge failed:", err instanceof Error ? err.message : String(err));
        return { spent: 0, balance: vnCoinBalanceAfter };
      }
    };

    if (!vnIsPlanCall) {
      let isExempt = false;
      let requireCoins = true;
      try {
        const [{ data: prof }, { data: admobCfgRow }] = await Promise.all([
          adminClient
            .from("profiles")
            .select("role, staff_role, staff_status, is_premium, premium_until")
            .eq("id", vnUser.id)
            .maybeSingle(),
          adminClient
            .from("app_settings")
            .select("value")
            .eq("key", "admob_config")
            .maybeSingle(),
        ]);
        const role = String(prof?.role || "").toLowerCase();
        const staffRole = String(prof?.staff_role || "").toLowerCase();
        const staffStatus = String(prof?.staff_status || "active").toLowerCase();
        const isActiveAdmin =
          role === "admin" ||
          role === "super_admin" ||
          (staffStatus === "active" && (staffRole === "admin" || staffRole === "super_admin"));
        const premiumUntilMs = prof?.premium_until ? new Date(prof.premium_until).getTime() : 0;
        const activeVip = Boolean(prof?.is_premium) && Boolean(prof?.premium_until) && premiumUntilMs > Date.now();
        isExempt = isActiveAdmin || activeVip;
        if (admobCfgRow?.value?.videoNotesCoins?.requireCoins === false) {
          requireCoins = false;
        }
      } catch (err) {
        console.error("[ai-gateway] video_notes entitlement lookup error:", err instanceof Error ? err.message : String(err));
      }

      if (!isExempt && requireCoins) {
        vnChargeRequired = true;
        // Initialize wallet safely if missing (uses server starter coin config)
        let walletBalance: number | null = null;
        let missingMigration = false;
        const { data: walletData, error: walletInitErr } = await adminClient.rpc("service_get_or_init_coin_wallet", {
          p_user_id: vnUser.id,
        });
        if (walletInitErr) {
          const msg = String(walletInitErr.message || "");
          const code = String((walletInitErr as any).code || "");
          if (code === "42883" || code === "PGRST202" || /does not exist|could not find the function/i.test(msg)) {
            // Fallback to direct balance check if 20261234 has not been applied yet
            const { data: wallet, error: walletErr } = await adminClient
              .from("user_coin_wallets")
              .select("balance")
              .eq("user_id", vnUser.id)
              .maybeSingle();
            if (walletErr) {
              missingMigration = /does not exist/i.test(String(walletErr.message || ""));
              if (!missingMigration) {
                return json({ error: "Coin balance check failed. Please retry." }, 503);
              }
            } else if (wallet && typeof wallet.balance === "number") {
              walletBalance = wallet.balance;
            }
          } else {
            return json({ error: "Coin balance check failed. Please retry." }, 503);
          }
        } else if (walletData?.success && typeof walletData.balance === "number") {
          walletBalance = walletData.balance;
        } else if (walletData && !walletData.success) {
          return json({ code: "INSUFFICIENT_COINS", error: "Aapke paas coins khatam ho gaye hain. Short Ad dekhkar free coins paao aur dobara try karo." }, 402);
        }

        if (!missingMigration) {
          if (walletBalance === null || walletBalance < 1) {
            return json({
              code: "INSUFFICIENT_COINS",
              error: "Aapke paas coins khatam ho gaye hain. Short Ad dekhkar free coins paao aur dobara try karo.",
            }, 402);
          }
          vnCoinBalanceAfter = walletBalance;
        } else {
          vnChargeRequired = false;
        }
      }
    }

    const videoUrl = typeof body.videoUrl === "string" ? body.videoUrl.trim().slice(0, 300) : "";
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const systemPrompt = typeof body.systemPrompt === "string" ? body.systemPrompt.trim() : "";
    const responseSchema = body.responseSchema && typeof body.responseSchema === "object" ? body.responseSchema : null;
    const maxOutputTokens = typeof body.maxOutputTokens === "number" && Number.isFinite(body.maxOutputTokens)
      ? Math.min(65_536, Math.max(4_096, Math.round(body.maxOutputTokens)))
      : 32_768;

    let urlOk = false;
    try {
      const u = new URL(videoUrl);
      const host = u.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
      urlOk = ["youtube.com", "youtu.be", "music.youtube.com", "youtube-nocookie.com"].includes(host) && u.protocol === "https:";
    } catch {}
    if (!urlOk) return json({ error: "Valid YouTube video link bhejo." }, 400);
    if (!vnIsPlanCall) {
      if (!prompt || prompt.length > 20_000) return json({ error: "Notes prompt missing ya bahut bada hai." }, 400);
      if (systemPrompt.length > 8_000) return json({ error: "System prompt bahut bada hai." }, 400);
      if (!responseSchema || JSON.stringify(responseSchema).length > 30_000) {
        return json({ error: "Notes format (schema) missing hai." }, 400);
      }
    }

    // All-provider pool: Gemini keys watch the video natively via file_data;
    // every other enabled provider (openai/claude/groq/openrouter) works from
    // the YouTube caption transcript (fallback below). cliproxy is skipped:
    // it is a local-only proxy and cannot be reached from the cloud gateway.
    // Separate Gemini cooldown selection from non-Gemini providers so a
    // healthy OpenRouter key can NEVER hide recovering Gemini keys and turn
    // geminiPool empty (which caused immediate 64ms false "no captions" errors).
    const { data: keyRows } = await adminClient
      .from("admin_ai_keys")
      .select("*")
      .eq("enabled", true)
      .order("priority", { ascending: true });
    const nowMs = Date.now();
    const isRecovered = (k: any) => !k.cooldown_until || new Date(k.cooldown_until).getTime() <= nowMs;
    const byRecoveryAndHealth = (a: any, b: any) => {
      const aHealthy = a.status === "available" ? 0 : 1;
      const bHealthy = b.status === "available" ? 0 : 1;
      if (aHealthy !== bHealthy) return aHealthy - bHealthy;
      return new Date(a.cooldown_until || 0).getTime() - new Date(b.cooldown_until || 0).getTime();
    };
    const decryptedRows = await Promise.all((keyRows || []).map((k: any) => decryptKeyRow(k)));
    const pool: any[] = decryptedRows.filter((k: any) => k.api_key && k.status !== "auth_failed" && k.provider !== "cliproxy");
    const geminiAll = pool.filter((k: any) => k.provider === "gemini");
    const geminiActive = geminiAll.filter(isRecovered).sort(byRecoveryAndHealth);
    const geminiPool = geminiActive.length > 0
      ? geminiActive
      : [...geminiAll].sort(byRecoveryAndHealth);
    const otherAll = pool
      .filter((k: any) => k.provider !== "gemini")
      .sort((a: any, b: any) =>
        ((PROVIDER_SPEED_RANK[a.provider] ?? 9) - (PROVIDER_SPEED_RANK[b.provider] ?? 9)) ||
        (Number(a.priority ?? 99) - Number(b.priority ?? 99))
      );
    const otherActive = otherAll.filter(isRecovered);
    const otherPool = otherActive.length > 0
      ? otherActive
      : [...otherAll].sort(byRecoveryAndHealth);
    const envGemini = (Deno.env.get("GEMINI_API_KEY") || "").trim();
    if (geminiPool.length === 0 && envGemini) {
      geminiPool.push({ id: "env-gemini-fallback", provider: "gemini", api_key: envGemini, model: "gemini-flash-latest", _ephemeral: true });
    }
    if (geminiPool.length === 0 && otherPool.length === 0) {
      return json({
        code: "SERVER_AI_NOT_CONFIGURED",
        error: "Admin AI pool me koi active key nahi hai. Admin panel -> AI API Management me pehle ek Gemini/OpenAI/Claude/Groq/OpenRouter key ON karo.",
      }, 503);
    }

    const telemetryUserId = vnUser?.id || "anonymous";
    const telemetryUserName = String(vnUser?.user_metadata?.full_name || vnUser?.user_metadata?.name || vnUser?.email?.split("@")?.[0] || "Student").slice(0, 60);
    const t0 = Date.now();
    // Stay safely inside Supabase Edge Function's ~146-150s wall-clock cap so
    // slow videos return a clean HTTP 504 JSON error + telemetry instead of
    // being killed silently with HTTP 546.
    const VN_WALL_BUDGET_MS = 128_000;
    const vnVideoId = /^[A-Za-z0-9_-]{11}$/.test(String(body.videoId || ""))
      ? String(body.videoId)
      : videoIdFromAnyUrl(videoUrl);
    const canonicalVideoUrl = vnVideoId ? `https://www.youtube.com/watch?v=${vnVideoId}` : videoUrl;
    const vnPromptLabel = `video_notes:${canonicalVideoUrl}`;
    let lastErrorMsg = "All Gemini keys are currently unavailable.";
    let lastErrorProvider = "";
    let lastErrorModel = "";
    let lastErrorStatus = 502;
    let videoLevelError = false;
    let geminiAttempted = false;

    const markVnSuccess = (candidate: any) => {
      if (candidate._ephemeral) return;
      const cachedCandidate = cachedKeyPool?.keys?.find((k: any) => k.id === candidate.id);
      if (cachedCandidate) {
        cachedCandidate.status = "available";
        cachedCandidate.cooldown_until = null;
        cachedCandidate.last_error = null;
        cachedCandidate.request_count = (Number(cachedCandidate.request_count) || 0) + 1;
      }
      void adminClient
        .rpc("increment_ai_key_request_count", { p_key_id: candidate.id })
        .then(
          (res: any) => {
            if (res?.error) {
              console.warn("[ai-gateway] increment_ai_key_request_count failed:", res.error.message);
            }
          },
          (err: any) => {
            console.warn("[ai-gateway] increment_ai_key_request_count rejected:", err?.message || err);
          }
        );
    };
    const markVnFailure = (candidate: any, statusCode: number, message: string) => {
      if (candidate._ephemeral) return;
      const isAuth = statusCode === 401 || statusCode === 403;
      const isRate = statusCode === 429;
      void adminClient.from("admin_ai_keys").update({
        status: isAuth ? "auth_failed" : isRate ? "rate_limited" : "temporarily_unavailable",
        cooldown_until: new Date(Date.now() + (isAuth ? 3_600_000 : 120_000)).toISOString(),
        last_error: String(message || "Video notes request failed").slice(0, 240),
        updated_at: new Date().toISOString(),
      }).eq("id", candidate.id).then(() => {}, () => {});
    };

    const classifyVideoNotesError = (statusCode: number, rawMsg: string): {
      isKeyError: boolean;
      isVideoError: boolean;
      httpStatus: number;
      telemetryMsg: string;
      userMessage: string;
    } => {
      const msg = String(rawMsg || "").trim();
      const isKeyError =
        statusCode === 401 ||
        statusCode === 403 ||
        /api key not valid|api_key_invalid|api key expired|api_key_service_blocked/i.test(msg);
      if (isKeyError) {
        return {
          isKeyError: true,
          isVideoError: false,
          httpStatus: 502,
          telemetryMsg: msg || `Gemini HTTP ${statusCode}`,
          userMessage: msg || `Gemini HTTP ${statusCode}`,
        };
      }
      if (/exceeds the maximum number of tokens|input token count|context length/i.test(msg)) {
        const userMessage = "Is video me captions nahi mile aur direct AI single-call limit aa gayi. Captions/auto-captions wala link use karo — usme koi time limit nahi hai.";
        return {
          isKeyError: false,
          isVideoError: true,
          httpStatus: 400,
          telemetryMsg: msg,
          userMessage,
        };
      }
      if (statusCode === 400) {
        const userMessage = "Yeh YouTube video AI ke liye available nahi hai (private, unlisted, live stream, age-restricted ya unsupported video ho sakta hai). Koi doosra public class link try karo.";
        return {
          isKeyError: false,
          isVideoError: true,
          httpStatus: 400,
          telemetryMsg: msg || "Request contains an invalid argument.",
          userMessage,
        };
      }
      if (statusCode === 429) {
        return {
          isKeyError: false,
          isVideoError: false,
          httpStatus: 429,
          telemetryMsg: msg || "Gemini rate limit reached",
          userMessage: "Abhi AI par bahut zyada requests aa rahi hain — 1 minute baad dobara try karo.",
        };
      }
      return {
        isKeyError: false,
        isVideoError: false,
        httpStatus: statusCode >= 500 ? statusCode : 502,
        telemetryMsg: msg || `Gemini HTTP ${statusCode}`,
        userMessage: msg || `Gemini HTTP ${statusCode}`,
      };
    };

    // ---- Chunked mode (live-proven necessary: one-shot generation for a
    // whole lecture exceeds the ~150s Edge wall-clock limit, HTTP 546).
    // "plan" reports how many caption chunks the video splits into;
    // "chunk" generates notes for exactly one chunk with any pool provider
    // (text in, JSON out — fits comfortably inside the time limit).
    const vnThinkingConfig = (mName: string): Record<string, unknown> => {
      if (/^gemini-3\./i.test(mName) || mName === "gemini-flash-lite-latest") {
        return { thinkingConfig: { thinkingLevel: "MINIMAL" } };
      }
      return { thinkingConfig: { thinkingBudget: 0 } };
    };

    if (vnMode === "plan") {
      const { transcript, durationSec: fetchedDurationSec } = vnVideoId
        ? await fetchVideoTranscriptAndDuration(vnVideoId)
        : { transcript: "", durationSec: 0 };
      const chunks = splitTranscriptChunks(transcript, 10);
      let maxTsSec = 0;
      if (transcript) {
        const tsMatches = transcript.matchAll(/^\[(\d+):(\d{2})\]/gm);
        for (const m of tsMatches) {
          const sec = Number(m[1]) * 60 + Number(m[2]);
          if (sec > maxTsSec) maxTsSec = sec;
        }
      }
      const clientHintDur =
        typeof body.durationSec === "number" && Number.isFinite(body.durationSec) && body.durationSec > 0
          ? Math.floor(body.durationSec)
          : 0;
      const durationSec = Math.max(fetchedDurationSec, maxTsSec > 0 ? maxTsSec + 20 : 0, clientHintDur);
      const hasCaptions = chunks.length > 0;
      const geminiAvailable = geminiPool.length > 0;
      const chunkMode = hasCaptions
        ? "transcript"
        : geminiAvailable
          ? (durationSec > 0 ? "video_slice" : "probe_slice")
          : "full";
      const sliceCount =
        !hasCaptions && durationSec > 0
          ? Math.max(1, Math.ceil(durationSec / VN_VIDEO_SLICE_SECONDS))
          : 0;
      const effectiveChunkCount = hasCaptions ? chunks.length : sliceCount;
      const waves = effectiveChunkCount > 0 ? Math.ceil(effectiveChunkCount / 3) : 1;
      const estimatedSec = hasCaptions
        ? Math.max(18, waves * 26)
        : effectiveChunkCount > 0
          ? Math.max(22, waves * 34)
          : 45;
      return json({
        hasCaptions,
        chunkMode,
        chunkCount: effectiveChunkCount,
        chunkMinutes: hasCaptions ? 10 : Math.round(VN_VIDEO_SLICE_SECONDS / 60),
        sliceSeconds: VN_VIDEO_SLICE_SECONDS,
        durationSec,
        estimatedSec,
        geminiAvailable,
        unlimitedByCoins: true,
      }, 200);
    }

    if (vnMode === "chunk") {
      const chunkIndex = typeof body.chunkIndex === "number" && Number.isFinite(body.chunkIndex)
        ? Math.floor(body.chunkIndex) : -1;
      const expectedTotal = typeof body.chunkCount === "number" && Number.isFinite(body.chunkCount)
        ? Math.floor(body.chunkCount) : 0;
      const subIndex = typeof body.subIndex === "number" && Number.isFinite(body.subIndex)
        ? Math.max(0, Math.floor(body.subIndex)) : 0;
      const subTotal = typeof body.subTotal === "number" && Number.isFinite(body.subTotal)
        ? Math.min(8, Math.max(1, Math.floor(body.subTotal))) : 1;
      const transcript = vnVideoId ? await fetchVideoTranscript(vnVideoId) : "";
      const chunks = splitTranscriptChunks(transcript, 10);
      if (!chunks.length) {
        return json({ error: "Is video ke captions nahi mile — chunk notes ke liye captions zaroori hain." }, 400);
      }
      if (chunkIndex < 0 || chunkIndex >= chunks.length) {
        return json({ error: `Galat chunk index (${chunkIndex}/${chunks.length}).` }, 400);
      }
      const chunkBody = sliceChunkSubPart(chunks[chunkIndex], subIndex, subTotal);
      const partLabel = subTotal > 1 ? `${chunkIndex + 1}.${subIndex + 1}/${subTotal}` : `${chunkIndex + 1}`;
      const chunkPrompt = `${prompt}\n\nVIDEO TRANSCRIPT — HISSAY ${partLabel} (sirf isi hisse ke notes banao; har line ke shuru me [m:ss] timestamp hai, use seconds me badal kar sections/MCQ timestamps me istemal karo):\n${chunkBody}`;
      const orderedPool = [...geminiPool, ...otherPool];
      let chunkLastError = "Koi bhi Admin API key is hisse ke liye jawab nahi de payi.";
      let chunkLastStatus = 502;
      let chunkTruncated = false;
      let chunkTimedOut = false;
      for (const candidate of orderedPool) {
        const remainingMs = VN_WALL_BUDGET_MS - (Date.now() - t0);
        if (remainingMs < 12_000) {
          chunkLastError = "Video ka yeh hissa bahut slow tha — time limit aa gaya.";
          chunkLastStatus = 504;
          chunkTimedOut = true;
          break;
        }
        try {
          const result = await callProviderChat({
            provider: candidate.provider,
            apiKey: candidate.api_key,
            model: candidate.model || "",
            prompt: chunkPrompt,
            systemPrompt,
            temperature: 0.35,
            jsonMode: true,
            fastJson: true,
            responseSchema: candidate.provider === "gemini" ? responseSchema : null,
            timeoutMs: Math.min(70_000, remainingMs),
            maxOutputTokens: Math.min(maxOutputTokens, 16_384),
          });
          if (!result.text?.trim()) continue;
          if (result.truncated) {
            chunkTruncated = true;
            chunkLastError = "AI ka jawab bahut bada hone ki wajah se beech me cut gaya (MAX_TOKENS).";
            chunkLastStatus = 502;
            continue;
          }
          const usage = normalizeUsage(result.usage, chunkPrompt, systemPrompt, result.text);
          markVnSuccess(candidate);
          const isFinalChunk = expectedTotal > 0 ? chunkIndex >= expectedTotal - 1 : chunkIndex >= chunks.length - 1;
          const serverTelemetryLogged = await recordServerTelemetry(adminClient, {
            userId: telemetryUserId, userName: telemetryUserName, provider: candidate.provider, model: result.model,
            queryType: isFinalChunk && subIndex >= subTotal - 1 ? "video_notes" : "video_notes_chunk",
            prompt: vnPromptLabel, responseText: result.text, usage,
            latencyMs: Date.now() - t0, status: "success", firstTokenMs: null, attempts: 1,
          });
          // Charge by parent chunkIndex so auto-halved sub-parts never double-charge.
          const charge = await chargeVideoNotesCoin(`chunk_${chunkIndex}`);
          return json({
            text: result.text, model: result.model, provider: candidate.provider, usage, serverTelemetryLogged,
            chunkIndex, chunkCount: chunks.length,
            coinsSpent: charge.spent, coinBalance: charge.balance,
          }, 200);
        } catch (err: any) {
          const st = Number(err?.status || 500);
          chunkLastError = String(err?.message || chunkLastError);
          chunkTimedOut = chunkTimedOut || st === 504 || /timed?\s*out|TimeoutError|AbortError/i.test(chunkLastError);
          chunkLastStatus = st === 504 ? 504 : 502;
          // Do NOT poison healthy keys on timeouts or schema/video 400s.
          if (st === 401 || st === 403 || st === 429) {
            markVnFailure(candidate, st, chunkLastError);
          }
          continue;
        }
      }
      return json({
        error: chunkLastError,
        ...(chunkTruncated
          ? { code: "OUTPUT_TRUNCATED", retrySmaller: true }
          : chunkTimedOut
            ? { code: "SLICE_TIMEOUT", retrySmaller: true }
            : {}),
      }, chunkLastStatus);
    }

    if (vnMode === "video_slice") {
      if (geminiPool.length === 0) {
        return json({
          code: "SERVER_AI_NOT_CONFIGURED",
          error: "Captionless video slicing ke liye Gemini key zaroori hai. Admin panel me ek Gemini key ON karo.",
        }, 503);
      }
      const startSec = typeof body.startSec === "number" && Number.isFinite(body.startSec)
        ? Math.max(0, Math.floor(body.startSec)) : -1;
      const endSec = typeof body.endSec === "number" && Number.isFinite(body.endSec)
        ? Math.floor(body.endSec) : -1;
      if (startSec < 0 || endSec <= startSec || (endSec - startSec) > 900) {
        return json({ error: `Galat video slice range (${startSec}s - ${endSec}s).` }, 400);
      }
      const slicePrompt = `${prompt}\n\nVIDEO TIME SLICE: Watch ONLY from ${captionClock(startSec)} (${startSec}s) to ${captionClock(endSec)} (${endSec}s) of this video. Report startTime and timestamp as absolute integer SECONDS from the beginning of the full video (between ${startSec} and ${endSec}). Ignore content outside this window.`;
      const sliceMaxTokens = Math.min(maxOutputTokens, 16_384);
      let sliceLastError = "Video ka yeh hissa generate nahi ho paya.";
      let sliceLastStatus = 502;
      let sliceTruncated = false;
      let sliceTimedOut = false;
      let sliceVideoUnsupported = false;
      let sliceMetaUnsupported = false;
      let sliceProvider = "gemini";
      let sliceModel = "";

      for (const candidate of geminiPool) {
        const remainingForCandidate = VN_WALL_BUDGET_MS - (Date.now() - t0);
        if (remainingForCandidate < 12_000) {
          sliceTimedOut = true;
          sliceLastStatus = 504;
          sliceLastError = "Video ka yeh hissa slow tha — chhote slice me dobara koshish hogi.";
          break;
        }
        const preferred = String(candidate.model || "").trim();
        const modelAttempts = Array.from(new Set([
          preferred && !/^gemini-(?:1\.|2\.0)/i.test(preferred) ? preferred : "gemini-3.5-flash-lite",
          "gemini-3.5-flash-lite",
          "gemini-flash-latest",
        ]));
        let stopSlice = false;
        for (let mi = 0; mi < modelAttempts.length; mi++) {
          const remainingMs = VN_WALL_BUDGET_MS - (Date.now() - t0);
          if (remainingMs < 12_000) {
            sliceTimedOut = true;
            sliceLastStatus = 504;
            sliceLastError = "Video ka yeh hissa slow tha — chhote slice me dobara koshish hogi.";
            stopSlice = true;
            break;
          }
          const mName = modelAttempts[mi];
          const hasMoreAttempts = mi < modelAttempts.length - 1;
          const attemptTimeoutMs = hasMoreAttempts
            ? Math.min(65_000, remainingMs)
            : Math.min(95_000, remainingMs);
          const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mName)}:generateContent`;
          const makeSliceBody = (includeFastThinking: boolean) => JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{
              role: "user",
              parts: [
                {
                  fileData: { fileUri: canonicalVideoUrl },
                  videoMetadata: { startOffset: `${startSec}s`, endOffset: `${endSec}s` },
                },
                { text: slicePrompt },
              ],
            }],
            generationConfig: {
              temperature: 0.35, topP: 0.95, maxOutputTokens: sliceMaxTokens,
              responseMimeType: "application/json", responseSchema,
              ...(includeFastThinking ? vnThinkingConfig(mName) : {}),
            },
          });
          let sliceBody = makeSliceBody(true);
          let res: Response;
          try {
            res = await fetch(geminiUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json", "x-goog-api-key": candidate.api_key },
              signal: AbortSignal.timeout(attemptTimeoutMs),
              body: sliceBody,
            });
            if (res.status === 400) {
              const peek = await res.clone().json().catch(() => null) as any;
              const peekMsg = String(peek?.error?.message || "");
              const isKey400 = /api key not valid|api_key_invalid|api key expired|api_key_service_blocked/i.test(peekMsg);
              const isMetaUnsupported = /video_?metadata|unknown name|cannot find field|not supported for youtube/i.test(peekMsg);
              const isToken400 = /exceeds the maximum number of tokens|input token count|context length/i.test(peekMsg);
              const isStrictOffsetPastEnd =
                body.allowEndReached === true &&
                startSec > 0 &&
                !isKey400 &&
                !isToken400 &&
                !isMetaUnsupported &&
                /(start_?offset|end_?offset|offset).*(exceed|beyond|out of range|greater than|past|invalid)|exceeds.*(?:video )?duration/i.test(peekMsg);
              const leftMs = VN_WALL_BUDGET_MS - (Date.now() - t0);
              if (!isKey400 && !isToken400 && !isStrictOffsetPastEnd && !isMetaUnsupported && leftMs >= 10_000) {
                sliceBody = makeSliceBody(false);
                res = await fetch(geminiUrl, {
                  method: "POST",
                  headers: { "Content-Type": "application/json", "x-goog-api-key": candidate.api_key },
                  signal: AbortSignal.timeout(Math.min(75_000, leftMs)),
                  body: sliceBody,
                });
              }
            }
            if (res.status === 400 || res.status === 401 || res.status === 403) {
              const peek = await res.clone().json().catch(() => null) as any;
              const peekMsg = String(peek?.error?.message || "");
              const keyRejected = res.status !== 400 || /api key not valid|api_key_invalid|api key expired/i.test(peekMsg);
              const leftMs = VN_WALL_BUDGET_MS - (Date.now() - t0);
              if (keyRejected && leftMs >= 10_000) {
                res = await fetch(geminiUrl, {
                  method: "POST",
                  headers: { "Content-Type": "application/json", Authorization: `Bearer ${candidate.api_key}` },
                  signal: AbortSignal.timeout(Math.min(75_000, leftMs)),
                  body: sliceBody,
                });
              }
            }
          } catch (fetchErr: any) {
            const msg = String(fetchErr?.message || "Video slice timed out");
            const isTimeout = /timed?\s*out|TimeoutError|AbortError/i.test(msg);
            sliceLastError = msg;
            sliceProvider = "gemini";
            sliceModel = mName;
            sliceLastStatus = isTimeout ? 504 : 502;
            sliceTimedOut = sliceTimedOut || isTimeout;
            if (isTimeout && VN_WALL_BUDGET_MS - (Date.now() - t0) < 25_000) {
              stopSlice = true;
              break;
            }
            continue;
          }
          const data = await res.json().catch(() => null);
          if (!res.ok) {
            const rawErrMsg = data?.error?.message || `Gemini HTTP ${res.status}`;
            const isKeyErr = /api key not valid|api_key_invalid|api key expired|api_key_service_blocked/i.test(rawErrMsg);
            const isTokenErr = /exceeds the maximum number of tokens|input token count|context length/i.test(rawErrMsg);
            const isClearMetaUnsupported =
              res.status === 400 &&
              /video_?metadata|unknown name|cannot find field|not supported for youtube/i.test(rawErrMsg);
            const isClearlyUnavailableVideo =
              /private|unlisted|unavailable|deleted|removed|live stream|age.?restricted|not found/i.test(rawErrMsg);
            // If this Gemini model rejects videoMetadata (or returns a generic
            // invalid-argument 400 on slice 0 after stripping thinkingConfig),
            // signal 422 VIDEO_SLICE_UNSUPPORTED so the client falls back to full mode.
            if (
              isClearMetaUnsupported ||
              (res.status === 400 && startSec === 0 && !isKeyErr && !isTokenErr && !isClearlyUnavailableVideo)
            ) {
              sliceMetaUnsupported = true;
              sliceLastError = rawErrMsg;
              sliceProvider = "gemini";
              sliceModel = mName;
              sliceLastStatus = 422;
              continue;
            }
            // Only treat an explicit offset-past-end 400 as endReached when the
            // caller is probing unknown video duration (allowEndReached === true).
            if (
              res.status === 400 &&
              body.allowEndReached === true &&
              startSec > 0 &&
              !isKeyErr &&
              !isTokenErr &&
              /(start_?offset|end_?offset|offset).*(exceed|beyond|out of range|greater than|past|invalid)|exceeds.*(?:video )?duration/i.test(rawErrMsg)
            ) {
              return json({ endReached: true, startSec, endSec }, 200);
            }
            const info = classifyVideoNotesError(res.status, rawErrMsg);
            sliceLastError = info.userMessage;
            sliceProvider = "gemini";
            sliceModel = mName;
            sliceLastStatus = info.httpStatus;
            if (info.isVideoError) {
              sliceVideoUnsupported = true;
              stopSlice = true;
              break;
            }
            if (res.status === 401 || res.status === 403 || res.status === 429) {
              markVnFailure(candidate, res.status, rawErrMsg);
              break;
            }
            if (res.status === 404 || res.status === 503) continue;
            markVnFailure(candidate, res.status, rawErrMsg);
            break;
          }
          if (data?.promptFeedback?.blockReason) {
            sliceLastError = `Gemini ne is video ko rok diya (${data.promptFeedback.blockReason}). Dusra video try karo.`;
            sliceLastStatus = 400;
            sliceVideoUnsupported = true;
            stopSlice = true;
            break;
          }
          const candidate0 = data?.candidates?.[0];
          const finishReason = String(candidate0?.finishReason || "");
          const text = (candidate0?.content?.parts || []).map((p: any) => (typeof p?.text === "string" ? p.text : "")).join("");
          if (!text.trim()) {
            sliceLastError = "Gemini ne khali jawab diya.";
            sliceLastStatus = 502;
            continue;
          }
          if (finishReason === "MAX_TOKENS") {
            sliceTruncated = true;
            sliceLastError = "Notes bahut lambe hone ki wajah se beech me cut gaye (MAX_TOKENS).";
            sliceLastStatus = 502;
            continue;
          }
          const meta = data?.usageMetadata;
          const usage = normalizeUsage(
            meta ? {
              inputTokens: Number(meta.promptTokenCount || 0) || undefined,
              outputTokens: Number(meta.candidatesTokenCount || 0) || undefined,
              totalTokens: Number(meta.totalTokenCount || 0) || undefined,
            } : undefined,
            `${vnPromptLabel}@${startSec}-${endSec}s`, systemPrompt, text
          );
          markVnSuccess(candidate);
          const serverTelemetryLogged = await recordServerTelemetry(adminClient, {
            userId: telemetryUserId, userName: telemetryUserName, provider: "gemini", model: mName,
            queryType: "video_notes_chunk", prompt: `${vnPromptLabel}@${startSec}-${endSec}s`, responseText: text, usage,
            latencyMs: Date.now() - t0, status: "success", firstTokenMs: null, attempts: 1,
          });
          // Charge by ending 10-min bucket (Math.floor((endSec - 1) / 600)) so 8-min
          // slices match 10 min = 1 Coin billing and auto-halved slices never double-charge.
          const charge = await chargeVideoNotesCoin(`bucket_${Math.floor(Math.max(0, endSec - 1) / 600)}`);
          return json({
            text, model: mName, provider: "gemini", usage, serverTelemetryLogged,
            startSec, endSec, coinsSpent: charge.spent, coinBalance: charge.balance,
          }, 200);
        }
        if (stopSlice) break;
      }

      await recordServerTelemetry(adminClient, {
        userId: telemetryUserId, userName: telemetryUserName, provider: sliceProvider, model: sliceModel || "gemini-flash-latest",
        queryType: "video_notes_chunk", prompt: `${vnPromptLabel}@${startSec}-${endSec}s`, responseText: "",
        usage: normalizeUsage(undefined, vnPromptLabel, systemPrompt, ""),
        latencyMs: Date.now() - t0, status: "error", errorMessage: sliceLastError, firstTokenMs: null, attempts: 1,
      });
      return json({
        error: sliceLastError,
        ...(sliceVideoUnsupported
          ? { code: "VIDEO_UNSUPPORTED" }
          : sliceMetaUnsupported && sliceLastStatus === 422
            ? { code: "VIDEO_SLICE_UNSUPPORTED" }
            : sliceTruncated
              ? { code: "OUTPUT_TRUNCATED", retrySmaller: true }
              : sliceTimedOut
                ? { code: "SLICE_TIMEOUT", retrySmaller: true }
                : {}),
      }, sliceLastStatus);
    }

    let finalUserErrorMsg = lastErrorMsg;
    let outputTruncated = false;
    for (const candidate of geminiPool) {
      const remainingForCandidate = VN_WALL_BUDGET_MS - (Date.now() - t0);
      if (remainingForCandidate < 15_000) {
        lastErrorMsg = "Video notes timeout budget exceeded before completion.";
        finalUserErrorMsg = "Video bahut lamba ya slow hai — server time limit aa gaya. Chhota lecture try karo ya Settings me apni Personal Gemini Key lagao.";
        lastErrorStatus = 504;
        break;
      }
      geminiAttempted = true;
      const preferred = String(candidate.model || "").trim();
      const modelAttempts = Array.from(new Set([
        preferred && !/^gemini-(?:1\.|2\.0)/i.test(preferred) ? preferred : "gemini-3.5-flash-lite",
        "gemini-3.5-flash-lite",
        "gemini-flash-latest",
      ]));
      let stopAllCandidates = false;
      for (let mi = 0; mi < modelAttempts.length; mi++) {
        const remainingMs = VN_WALL_BUDGET_MS - (Date.now() - t0);
        if (remainingMs < 15_000) {
          lastErrorMsg = "Video notes timeout budget exceeded before completion.";
          finalUserErrorMsg = "Video bahut lamba ya slow hai — server time limit aa gaya. Chhota lecture try karo ya Settings me apni Personal Gemini Key lagao.";
          lastErrorStatus = 504;
          stopAllCandidates = true;
          break;
        }
        const mName = modelAttempts[mi];
        const hasMoreModels = mi < modelAttempts.length - 1;
        const attemptTimeoutMs = hasMoreModels
          ? Math.min(70_000, remainingMs)
          : Math.min(110_000, remainingMs);
        let res: Response;
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mName)}:generateContent`;
        const makeGeminiBody = (includeFastThinking: boolean) => JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ file_data: { file_uri: canonicalVideoUrl } }, { text: prompt }] }],
          generationConfig: {
            temperature: 0.35, topP: 0.95, maxOutputTokens,
            responseMimeType: "application/json", responseSchema,
            ...(includeFastThinking ? vnThinkingConfig(mName) : {}),
          },
        });
        let geminiBody = makeGeminiBody(true);
        try {
          res = await fetch(geminiUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": candidate.api_key },
            signal: AbortSignal.timeout(attemptTimeoutMs),
            body: geminiBody,
          });
          // Gemini v1beta often returns a generic "Request contains an invalid
          // argument." message without naming thinkingConfig — strip it and
          // retry once before treating the 400 as a video rejection.
          if (res.status === 400) {
            const peek = await res.clone().json().catch(() => null) as any;
            const peekMsg = String(peek?.error?.message || "");
            const isKey400 = /api key not valid|api_key_invalid|api key expired|api_key_service_blocked/i.test(peekMsg);
            const isToken400 = /exceeds the maximum number of tokens|input token count|context length/i.test(peekMsg);
            const leftMs = VN_WALL_BUDGET_MS - (Date.now() - t0);
            if (!isKey400 && !isToken400 && leftMs >= 10_000) {
              geminiBody = makeGeminiBody(false);
              res = await fetch(geminiUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-goog-api-key": candidate.api_key },
                signal: AbortSignal.timeout(Math.min(110_000, leftMs)),
                body: geminiBody,
              });
            }
          }
          // Newer "AQ." auth keys and OAuth tokens are rejected in the
          // x-goog-api-key header but accepted as a Bearer token — retry once
          // with that scheme before giving up on this key (NoteTube pattern).
          if (res.status === 400 || res.status === 401 || res.status === 403) {
            const peek = await res.clone().json().catch(() => null) as any;
            const peekMsg = String(peek?.error?.message || "");
            const keyRejected = res.status !== 400 || /api key not valid|api_key_invalid|api key expired/i.test(peekMsg);
            const leftMs = VN_WALL_BUDGET_MS - (Date.now() - t0);
            if (keyRejected && leftMs >= 10_000) {
              res = await fetch(geminiUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${candidate.api_key}` },
                signal: AbortSignal.timeout(Math.min(110_000, leftMs)),
                body: geminiBody,
              });
            }
          }
        } catch (fetchErr: any) {
          const msg = String(fetchErr?.message || "Video notes request timed out");
          const isTimeout = /timed?\s*out|TimeoutError|AbortError/i.test(msg);
          lastErrorMsg = msg;
          finalUserErrorMsg = isTimeout
            ? "Video bahut lamba ya slow hai — server time limit aa gaya. Chhota lecture try karo ya Settings me apni Personal Gemini Key lagao."
            : msg;
          lastErrorProvider = "gemini";
          lastErrorModel = mName;
          lastErrorStatus = isTimeout ? 504 : 502;
          if (isTimeout && VN_WALL_BUDGET_MS - (Date.now() - t0) < 25_000) {
            stopAllCandidates = true;
            break;
          }
          continue;
        }
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          const rawErrMsg = data?.error?.message || `Gemini HTTP ${res.status}`;
          const info = classifyVideoNotesError(res.status, rawErrMsg);
          lastErrorMsg = info.telemetryMsg;
          finalUserErrorMsg = info.userMessage;
          lastErrorProvider = "gemini";
          lastErrorModel = mName;
          lastErrorStatus = info.httpStatus;
          if (info.isVideoError) {
            // Video-level rejection (invalid/private/live/>1M tokens): NEVER
            // poison healthy Gemini keys and NEVER retry the same bad video on
            // the remaining keys in the pool!
            videoLevelError = true;
            stopAllCandidates = true;
            break;
          }
          if (res.status === 401 || res.status === 403 || res.status === 429) {
            markVnFailure(candidate, res.status, rawErrMsg);
            break; // next key
          }
          if (res.status === 404 || res.status === 503) continue; // next model
          markVnFailure(candidate, res.status, rawErrMsg);
          break;
        }
        if (data?.promptFeedback?.blockReason) {
          lastErrorMsg = `Gemini promptFeedback blockReason=${data.promptFeedback.blockReason}`;
          finalUserErrorMsg = `Gemini ne is video ko rok diya (${data.promptFeedback.blockReason}). Dusra video try karo.`;
          lastErrorProvider = "gemini";
          lastErrorModel = mName;
          lastErrorStatus = 400;
          videoLevelError = true;
          stopAllCandidates = true;
          break;
        }
        const candidate0 = data?.candidates?.[0];
        const finishReason = String(candidate0?.finishReason || "");
        const text = (candidate0?.content?.parts || []).map((p: any) => (typeof p?.text === "string" ? p.text : "")).join("");
        if (!text.trim()) {
          lastErrorMsg = "Gemini ne khali jawab diya. Dobara try karo.";
          finalUserErrorMsg = lastErrorMsg;
          lastErrorProvider = "gemini";
          lastErrorModel = mName;
          lastErrorStatus = 502;
          continue;
        }
        if (finishReason === "MAX_TOKENS") {
          outputTruncated = true;
          lastErrorMsg = `Gemini output truncated at MAX_TOKENS (model=${mName})`;
          finalUserErrorMsg = "Notes bahut lambe hone ki wajah se beech me cut gaye — 'Short' style ya kam MCQs chuno, ya apni Personal Gemini Key lagao.";
          lastErrorProvider = "gemini";
          lastErrorModel = mName;
          lastErrorStatus = 502;
          continue;
        }
        const meta = data?.usageMetadata;
        const usage = normalizeUsage(
          meta ? {
            inputTokens: Number(meta.promptTokenCount || 0) || undefined,
            outputTokens: Number(meta.candidatesTokenCount || 0) || undefined,
            totalTokens: Number(meta.totalTokenCount || 0) || undefined,
          } : undefined,
          vnPromptLabel, systemPrompt, text
        );
        markVnSuccess(candidate);
        const serverTelemetryLogged = await recordServerTelemetry(adminClient, {
          userId: telemetryUserId, userName: telemetryUserName, provider: "gemini", model: mName,
          queryType: "video_notes", prompt: vnPromptLabel, responseText: text, usage,
          latencyMs: Date.now() - t0, status: "success", firstTokenMs: null, attempts: 1,
        });
        const charge = await chargeVideoNotesCoin(body.afterSliceFallback === true ? "bucket_0" : "full");
        return json({ text, model: mName, provider: "gemini", usage, serverTelemetryLogged, coinsSpent: charge.spent, coinBalance: charge.balance }, 200);
      }
      if (stopAllCandidates) break;
    }

    // ---- Fallback: non-Gemini Admin keys read the caption transcript ----
    // Reached when the pool has no Gemini key, or every Gemini key failed with
    // a provider/key error (NOT when the video itself was rejected or timed out).
    // OpenAI/Claude/Groq/OpenRouter cannot watch YouTube directly, so they
    // receive the timestamped transcript in the prompt instead.
    if (!videoLevelError && lastErrorStatus !== 504 && otherPool.length > 0 && VN_WALL_BUDGET_MS - (Date.now() - t0) >= 10_000) {
      const transcript = vnVideoId ? await fetchVideoTranscript(vnVideoId) : "";
      if (transcript) {
        const safeSingleShotTranscript = transcript.length <= 120_000
          ? transcript
          : `${transcript.slice(0, 120_000)}\n[...transcript truncated for single-call fallback...]`;
        const transcriptPrompt = `${prompt}\n\nVIDEO TRANSCRIPT (har line ke shuru me [m:ss] timestamp hai — sections aur MCQ timestamps ke liye vahi istemal karo):\n${safeSingleShotTranscript}`;
        for (const candidate of otherPool) {
          const leftMs = VN_WALL_BUDGET_MS - (Date.now() - t0);
          if (leftMs < 10_000) break;
          try {
            const result = await callProviderChat({
              provider: candidate.provider,
              apiKey: candidate.api_key,
              model: candidate.model || "",
              prompt: transcriptPrompt,
              systemPrompt,
              temperature: 0.35,
              jsonMode: true,
              fastJson: true,
              timeoutMs: Math.min(100_000, leftMs),
              maxOutputTokens: Math.min(maxOutputTokens, 16_384),
            });
            if (!result.text?.trim()) continue;
            if (result.truncated) {
              outputTruncated = true;
              lastErrorMsg = `${candidate.provider} output truncated (MAX_TOKENS)`;
              finalUserErrorMsg = "Notes bahut lambe hone ki wajah se beech me cut gaye — 'Short' style ya kam MCQs chuno.";
              lastErrorProvider = String(candidate.provider || lastErrorProvider);
              lastErrorModel = String(result.model || lastErrorModel);
              continue;
            }
            const usage = normalizeUsage(result.usage, transcriptPrompt, systemPrompt, result.text);
            markVnSuccess(candidate);
            const serverTelemetryLogged = await recordServerTelemetry(adminClient, {
              userId: telemetryUserId, userName: telemetryUserName, provider: candidate.provider, model: result.model,
              queryType: "video_notes", prompt: vnPromptLabel, responseText: result.text, usage,
              latencyMs: Date.now() - t0, status: "success", firstTokenMs: null, attempts: 1,
            });
            const charge = await chargeVideoNotesCoin(body.afterSliceFallback === true ? "bucket_0" : "full");
            return json({ text: result.text, model: result.model, provider: candidate.provider, usage, serverTelemetryLogged, coinsSpent: charge.spent, coinBalance: charge.balance }, 200);
          } catch (err: any) {
            const st = Number(err?.status || 500);
            lastErrorMsg = String(err?.message || lastErrorMsg);
            finalUserErrorMsg = lastErrorMsg;
            lastErrorProvider = String(candidate.provider || lastErrorProvider);
            lastErrorModel = String(candidate.model || lastErrorModel);
            if (st === 401 || st === 403 || st === 429) {
              markVnFailure(candidate, st, lastErrorMsg);
            }
            continue;
          }
        }
      } else {
        const missingCaptionsMsg = "Is video ke captions nahi mile aur Gemini pool se notes nahi ban paye. Admin panel me Gemini key ON karke dobara try karo, ya captions wala dusra video bhejo.";
        if (!geminiAttempted) {
          lastErrorProvider = String(otherPool[0]?.provider || "gemini");
          lastErrorModel = String(otherPool[0]?.model || "");
          lastErrorMsg = missingCaptionsMsg;
          finalUserErrorMsg = missingCaptionsMsg;
        } else {
          lastErrorMsg = `${lastErrorMsg} | Fallback: ${missingCaptionsMsg}`;
        }
      }
    }

    await recordServerTelemetry(adminClient, {
      userId: telemetryUserId, userName: telemetryUserName,
      provider: lastErrorProvider || (geminiPool[0] || otherPool[0])?.provider || "gemini",
      model: lastErrorModel || String((geminiPool[0] || otherPool[0])?.model || "gemini-flash-latest"),
      queryType: "video_notes",
      prompt: vnPromptLabel, responseText: "", usage: normalizeUsage(undefined, vnPromptLabel, systemPrompt, ""),
      latencyMs: Date.now() - t0, status: "error", errorMessage: lastErrorMsg, firstTokenMs: null, attempts: 1,
    });
    return json({
      error: finalUserErrorMsg,
      ...(videoLevelError ? { code: "VIDEO_UNSUPPORTED" } : outputTruncated ? { code: "OUTPUT_TRUNCATED" } : {}),
    }, lastErrorStatus);
  }

  // ---- All remaining actions are strictly ADMIN-ONLY ----
  const authCheck = await isAuthorizedAdmin(adminClient, req);
  if (!authCheck.ok) {
    return json({ error: authCheck.error }, authCheck.status);
  }

  if (action === "list_configs") {
    const { data, error } = await adminClient
      .from("admin_ai_keys")
      .select("id, name, provider, api_key, model, enabled, priority, status, cooldown_until, last_error, request_count, created_at, updated_at")
      .order("priority", { ascending: true });
    if (error) return json({ error: "Failed to load AI configurations" }, 500);

    const configs = await Promise.all((data || []).map(async (row: any) => {
      let plainKey = "";
      try {
        plainKey = await decryptSecret(row.api_key);
      } catch (err) {
        console.error("[ai-gateway] list_configs decrypt failed for key", row.id, err instanceof Error ? err.message : String(err));
      }
      return {
        id: row.id,
        name: row.name,
        provider: row.provider,
        apiKey: maskKey(plainKey),
        model: row.model,
        enabled: row.enabled,
        priority: row.priority,
        status: row.status,
        cooldownUntil: row.cooldown_until,
        lastError: row.last_error,
        requestCount: row.request_count,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    }));

    return json({ configs }, 200);
  }

  if (action === "save_config") {
    const id = String(body.id || `key_${Date.now()}`).trim();
    const name = String(body.name || "").trim();
    const provider = String(body.provider || "gemini").trim().toLowerCase();
    const model = String(body.model || "").trim();
    const enabled = body.enabled !== undefined ? Boolean(body.enabled) : true;
    const priority = typeof body.priority === "number" && Number.isFinite(body.priority)
      ? Math.max(1, Math.min(999, Math.round(body.priority)))
      : 1;
    const rawKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";

    if (!name || name.length > 80) return json({ error: "Valid name required" }, 400);
    if (!ALLOWED_PROVIDERS.has(provider)) return json({ error: "Unsupported AI provider" }, 400);
    if (!model || model.length > 100) return json({ error: "Valid model ID required" }, 400);

    const { data: existing } = await adminClient
      .from("admin_ai_keys")
      .select("id, api_key")
      .eq("id", id)
      .maybeSingle();

    const isMaskedInput = !rawKey || rawKey.includes("****") || rawKey.includes("••••");
    let finalKey = rawKey;
    if (isMaskedInput) {
      try {
        finalKey = await decryptSecret(existing?.api_key);
      } catch (err) {
        console.error("[ai-gateway] save_config decrypt failed:", err instanceof Error ? err.message : String(err));
        return json({ error: "Stored API key could not be decrypted. Check AI_KEYS_ENCRYPTION_SECRET or re-enter the key." }, 500);
      }
    }
    if (!finalKey) {
      return json({ error: "API key is required" }, 400);
    }

    // Double verification: prove key+model works live BEFORE saving, so a
    // dead/wrong key can never enter the pool and fail students later.
    // cliproxy is the single exception — it is a local-only proxy that the
    // cloud gateway cannot reach, so it is saved without a live check.
    if (provider !== "cliproxy") {
      try {
        await callProviderChat({
          provider,
          apiKey: finalKey,
          model,
          prompt: "Reply with OK in one word.",
          temperature: 0,
          timeoutMs: 10_000,
        });
      } catch (verifyErr: any) {
        return json({
          error: `Key verify nahi hui (${provider}/${model}): ${String(verifyErr?.message || "request failed").slice(0, 180)} — key ya model check karke dobara save karo.`,
        }, 400);
      }
    }

    if (!getEncryptionSecret()) {
      console.warn("[ai-gateway] AI_KEYS_ENCRYPTION_SECRET is not set; storing key without app-layer encryption.");
    }
    const storedApiKey = await encryptSecret(finalKey);

    const { error } = await adminClient
      .from("admin_ai_keys")
      .upsert({
        id,
        name,
        provider,
        api_key: storedApiKey,
        model,
        enabled,
        priority,
        status: enabled ? "available" : "disabled",
        cooldown_until: null,
        last_error: null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "id" });

    if (error) return json({ error: "Could not save AI configuration" }, 500);
    invalidateKeyPoolCache();
    return json({ success: true, id, apiKey: maskKey(finalKey) }, 200);
  }

  if (action === "delete_config") {
    const id = String(body.id || "").trim();
    if (!id) return json({ error: "Missing config id" }, 400);
    const { error } = await adminClient.from("admin_ai_keys").delete().eq("id", id);
    if (error) return json({ error: "Failed to delete config" }, 500);
    invalidateKeyPoolCache();
    return json({ success: true }, 200);
  }

  if (action === "toggle_config") {
    const id = String(body.id || "").trim();
    const enabled = Boolean(body.enabled);
    if (!id) return json({ error: "Missing config id" }, 400);
    const { error } = await adminClient
      .from("admin_ai_keys")
      .update({
        enabled,
        status: enabled ? "available" : "disabled",
        cooldown_until: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) return json({ error: "Failed to toggle config" }, 500);
    invalidateKeyPoolCache();
    return json({ success: true }, 200);
  }

  if (action === "reset_config") {
    const id = String(body.id || "").trim();
    if (!id) return json({ error: "Missing config id" }, 400);
    const { error } = await adminClient
      .from("admin_ai_keys")
      .update({
        status: "available",
        cooldown_until: null,
        last_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) return json({ error: "Failed to reset status" }, 500);
    invalidateKeyPoolCache();
    return json({ success: true }, 200);
  }

  if (action === "reorder_configs") {
    const priorities = body.priorities && typeof body.priorities === "object" ? body.priorities : {};
    for (const [id, prio] of Object.entries(priorities)) {
      if (typeof prio === "number" && Number.isFinite(prio)) {
        await adminClient
          .from("admin_ai_keys")
          .update({ priority: Math.max(1, Math.min(999, Math.round(prio))), updated_at: new Date().toISOString() })
          .eq("id", id);
      }
    }
    invalidateKeyPoolCache();
    return json({ success: true }, 200);
  }

  if (action === "get_status") {
    const { data: keys } = await adminClient.from("admin_ai_keys").select("id, enabled, status, cooldown_until, last_error, request_count, updated_at");
    const { data: rot } = await adminClient.from("admin_ai_rotation_settings").select("policy").eq("id", "default").maybeSingle();
    const nowIso = new Date().toISOString();
    const all = keys || [];
    const healthy = all.filter((k: any) => k.enabled && k.status !== "auth_failed" && (!k.cooldown_until || k.cooldown_until <= nowIso));
    const cooldowns: Record<string, number> = {};
    for (const k of all) {
      if (k.cooldown_until && k.cooldown_until > nowIso) {
        cooldowns[k.id] = Math.max(1, Math.ceil((new Date(k.cooldown_until).getTime() - Date.now()) / 1000));
      }
    }
    return json({
      policy: rot?.policy || "priority_failover",
      totalKeys: all.length,
      healthyKeys: healthy.length,
      cooldowns,
      recentEvents: all
        .filter((k: any) => k.last_error)
        .map((k: any) => ({ id: k.id, status: k.status, error: k.last_error, updatedAt: k.updated_at }))
        .slice(0, 10),
    }, 200);
  }

  if (action === "set_policy") {
    const policy = body.policy === "round_robin" ? "round_robin" : "priority_failover";
    await adminClient
      .from("admin_ai_rotation_settings")
      .upsert({ id: "default", policy, updated_at: new Date().toISOString() }, { onConflict: "id" });
    invalidateKeyPoolCache();
    return json({ success: true, policy }, 200);
  }

  if (action === "test_key") {
    let apiKey =
      typeof body.apiKey === "string" &&
      !body.apiKey.includes("••••") &&
      !body.apiKey.includes("****")
        ? body.apiKey.trim()
        : "";
    let provider = String(body.provider || "").trim().toLowerCase();
    let model = String(body.model || "").trim();

    if (!apiKey && body.configId) {
      const { data: cfg } = await adminClient
        .from("admin_ai_keys")
        .select("api_key, provider, model")
        .eq("id", String(body.configId))
        .maybeSingle();
      if (!cfg) return json({ success: false, error: "Saved configuration not found" }, 404);
      apiKey = await decryptSecret(cfg.api_key).catch(() => "");
      provider = provider || String(cfg.provider || "").trim().toLowerCase();
      model = model || cfg.model;
    }

    provider = provider || "gemini";
    if (!apiKey) return json({ success: false, error: "API key required for testing" }, 400);
    if (!ALLOWED_PROVIDERS.has(provider)) return json({ success: false, error: "Unsupported provider" }, 400);

    const t0 = Date.now();
    try {
      const res = await callProviderChat({
        provider,
        apiKey,
        model: model || "gemini-flash-lite-latest",
        prompt: "Reply with OK in one word.",
        temperature: 0,
      });
      const latencyMs = Date.now() - t0;
      if (body.configId) {
        await adminClient
          .from("admin_ai_keys")
          .update({ status: "available", cooldown_until: null, last_error: null, updated_at: new Date().toISOString() })
          .eq("id", String(body.configId));
        invalidateKeyPoolCache();
      }
      return json({
        success: true,
        latencyMs,
        message: `Verified (${res.model}) in ${latencyMs}ms.`,
      }, 200);
    } catch (err: any) {
      const errorMsg = String(err?.message || "Verification failed").slice(0, 240);
      if (body.configId) {
        const statusCode = Number(err?.status || 500);
        const isAuth = statusCode === 401 || statusCode === 403;
        const isRate = statusCode === 429;
        const nextStatus = isAuth ? "auth_failed" : isRate ? "rate_limited" : "temporarily_unavailable";
        const cooldownMs = isAuth ? 3_600_000 : 120_000;
        await adminClient
          .from("admin_ai_keys")
          .update({
            status: nextStatus,
            cooldown_until: new Date(Date.now() + cooldownMs).toISOString(),
            last_error: errorMsg,
            updated_at: new Date().toISOString(),
          })
          .eq("id", String(body.configId));
        invalidateKeyPoolCache();
      }
      return json({
        success: false,
        latencyMs: Date.now() - t0,
        error: errorMsg.slice(0, 200),
      }, 200);
    }
  }

  if (action === "list_provider_models") {
    const provider = String(body.provider || "gemini").trim().toLowerCase();
    let apiKey =
      typeof body.apiKey === "string" &&
      !body.apiKey.includes("••••") &&
      !body.apiKey.includes("****")
        ? body.apiKey.trim()
        : "";

    if (!apiKey) {
      const { data: keyRow } = await adminClient
        .from("admin_ai_keys")
        .select("api_key")
        .eq("provider", provider)
        .eq("enabled", true)
        .order("priority", { ascending: true })
        .limit(1)
        .maybeSingle();
      const decryptedRowKey = keyRow?.api_key ? await decryptSecret(keyRow.api_key).catch(() => "") : "";
      apiKey = decryptedRowKey || (provider === "gemini" ? (Deno.env.get("GEMINI_API_KEY") || "").trim() : "");
    }

    if (!apiKey) {
      return json({ models: [] }, 200);
    }

    try {
      if (provider === "gemini") {
        const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
          headers: { "x-goog-api-key": apiKey },
          signal: AbortSignal.timeout(8000),
        });
        const data = await res.json().catch(() => null);
        const models = Array.isArray(data?.models)
          ? data.models
              .filter((m: any) => Array.isArray(m?.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
              .map((m: any) => {
                const id = String(m.name || "").replace(/^models\//, "");
                return {
                  id,
                  name: id,
                  displayName: m.displayName || id,
                  provider: "gemini",
                  description: m.description || "",
                };
              })
              .filter((m: any) => m.id)
          : [];
        return json({ models }, 200);
      }

      if (provider === "openai") {
        const res = await fetch("https://api.openai.com/v1/models", {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(8000),
        });
        const data = await res.json().catch(() => null);
        const models = Array.isArray(data?.data)
          ? data.data
              .filter((m: any) => m?.id && !/(embedding|whisper|tts|dall-e|moderation)/i.test(String(m.id)))
              .map((m: any) => ({ id: m.id, name: m.id, displayName: m.id, provider: "openai", description: "" }))
          : [];
        return json({ models }, 200);
      }

      if (provider === "claude") {
        const res = await fetch("https://api.anthropic.com/v1/models", {
          headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
          signal: AbortSignal.timeout(8000),
        });
        const data = await res.json().catch(() => null);
        const models = Array.isArray(data?.data)
          ? data.data.map((m: any) => ({
              id: m.id,
              name: m.display_name || m.id,
              displayName: m.display_name || m.id,
              provider: "claude",
              description: "",
            })).filter((m: any) => m.id)
          : [];
        return json({ models }, 200);
      }

      if (provider === "openrouter") {
        const res = await fetch("https://openrouter.ai/api/v1/models", {
          headers: { Authorization: `Bearer ${apiKey}`, "HTTP-Referer": "https://dishapyq.online", "X-Title": "Disha PYQ" },
          signal: AbortSignal.timeout(8000),
        });
        const data = await res.json().catch(() => null);
        const models = Array.isArray(data?.data)
          ? data.data.map((m: any) => ({
              id: m.id,
              name: m.name || m.id,
              displayName: m.name || m.id,
              provider: "openrouter",
              description: Array.isArray(m.context_length) ? "" : (m.context_length ? `${m.context_length} ctx` : ""),
            })).filter((m: any) => m.id)
          : [];
        return json({ models }, 200);
      }

      if (provider === "groq") {
        const res = await fetch("https://api.groq.com/openai/v1/models", {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(8000),
        });
        const data = await res.json().catch(() => null);
        const models = Array.isArray(data?.data)
          ? data.data
              .filter((m: any) => m?.id && !String(m.id).includes("whisper"))
              .map((m: any) => ({
                id: m.id,
                name: m.id,
                displayName: m.id,
                provider: "groq",
                description: m.owned_by ? `Owned by ${m.owned_by}` : "",
              }))
          : [];
        return json({ models }, 200);
      }
    } catch {
      // Return empty list cleanly to allow UI recommended fallback
    }
    return json({ models: [] }, 200);
  }

  return json({ error: "Unsupported action" }, 400);
});
