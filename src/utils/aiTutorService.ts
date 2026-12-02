import { loadSettingsFromStorage } from "./storage";
import { executeAICompletion, PROVIDER_RECOMMENDED_MODELS } from "./aiProviderService";
import { AIProvider, Question } from "../types";
import { recordAIUsage } from "./aiUsageTracker";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
  suggestedAction?: {
    label: string;
    tab?: string;
    action?: string;
  };
}

const AI_TUTOR_CACHE_KEY = "disha2020_ai_tutor_cache_v1";

function getCachedAnswer(cacheKey: string): string | null {
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(AI_TUTOR_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed[cacheKey] || null;
  } catch {
    return null;
  }
}

function setCachedAnswer(cacheKey: string, answer: string): void {
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") return;
    const raw = localStorage.getItem(AI_TUTOR_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    parsed[cacheKey] = answer;
    // Keep cache size bounded to last 100 queries
    const keys = Object.keys(parsed);
    if (keys.length > 100) {
      delete parsed[keys[0]];
    }
    localStorage.setItem(AI_TUTOR_CACHE_KEY, JSON.stringify(parsed));
  } catch {}
}

export function getActiveAICredentials(): {
  configured: boolean;
  provider: AIProvider;
  apiKey: string;
  model: string;
} {
  const settings = loadSettingsFromStorage();
  const envGemini = (typeof import.meta !== "undefined" && import.meta.env?.VITE_GEMINI_API_KEY) || "";

  // 1. If user explicitly enabled personal keys mode, use their personal key
  if (settings.aiMode === "personal_keys" || settings.useCustomApiKey) {
    const keys = Array.isArray(settings.personalAiKeys) ? settings.personalAiKeys : [];
    let activeKey = keys.find((k: any) => k.id === settings.activePersonalKeyId && k.enabled && k.apiKey?.trim())
      || keys.find((k: any) => k.enabled && k.apiKey?.trim());

    if (activeKey && activeKey.apiKey?.trim()) {
      const provider = activeKey.provider || "gemini";
      const defaultModel = PROVIDER_RECOMMENDED_MODELS[provider]?.[0]?.id || "gemini-flash-lite-latest";
      let chosenModel = activeKey.model || defaultModel;
      if (provider === "gemini" && (!chosenModel || chosenModel.includes("2.0") || chosenModel.includes("1.5") || chosenModel.includes("2.5") || chosenModel === "default" || chosenModel === "gemini-flash-latest")) {
        chosenModel = "gemini-flash-lite-latest";
      }
      return {
        configured: true,
        provider,
        apiKey: activeKey.apiKey.trim(),
        model: chosenModel,
      };
    }

    if (settings.geminiApiKey?.trim()) {
      return {
        configured: true,
        provider: "gemini",
        apiKey: settings.geminiApiKey.trim(),
        model: "gemini-flash-lite-latest",
      };
    }
  }

  // 2. Global / Platform default fallback (built-in Vercel/Vite environment key)
  if (envGemini.trim()) {
    return {
      configured: true,
      provider: "gemini",
      apiKey: envGemini.trim(),
      model: "gemini-flash-lite-latest",
    };
  }

  // 3. Secondary fallback: check if user has custom keys even if aiMode was not explicitly switched
  const keys = Array.isArray(settings.personalAiKeys) ? settings.personalAiKeys : [];
  let activeKey = keys.find((k: any) => k.id === settings.activePersonalKeyId && k.enabled && k.apiKey?.trim())
    || keys.find((k: any) => k.enabled && k.apiKey?.trim());

  if (activeKey && activeKey.apiKey?.trim()) {
    const provider = activeKey.provider || "gemini";
    const defaultModel = PROVIDER_RECOMMENDED_MODELS[provider]?.[0]?.id || "gemini-flash-lite-latest";
    let chosenModel = activeKey.model || defaultModel;
    if (provider === "gemini" && (!chosenModel || chosenModel.includes("2.0") || chosenModel.includes("1.5") || chosenModel.includes("2.5") || chosenModel === "default" || chosenModel === "gemini-flash-latest")) {
      chosenModel = "gemini-flash-lite-latest";
    }
    return {
      configured: true,
      provider,
      apiKey: activeKey.apiKey.trim(),
      model: chosenModel,
    };
  }

  if (settings.geminiApiKey?.trim()) {
    return {
      configured: true,
      provider: "gemini",
      apiKey: settings.geminiApiKey.trim(),
      model: "gemini-flash-lite-latest",
    };
  }

  const envOpenRouter = (typeof import.meta !== "undefined" && import.meta.env?.VITE_OPENROUTER_API_KEY) || "";
  if (envOpenRouter.trim()) {
    return {
      configured: true,
      provider: "openrouter",
      apiKey: envOpenRouter.trim(),
      model: "deepseek/deepseek-chat",
    };
  }

  // Antigravity Pro Local Proxy auto-detection (if actively configured)
  const envProxyUrl = (typeof import.meta !== "undefined" && import.meta.env?.VITE_AI_PROXY_URL) || "";
  const envProxyKey = (typeof import.meta !== "undefined" && import.meta.env?.VITE_AI_PROXY_KEY) || "";
  if (envProxyUrl && envProxyKey && envProxyKey !== "cliproxy-local") {
    return {
      configured: true,
      provider: "cliproxy",
      apiKey: envProxyKey,
      model: "gemini-flash-latest",
    };
  }

  return {
    configured: false,
    provider: "gemini",
    apiKey: "",
    model: "gemini-flash-latest",
  };
}

const SYSTEM_PROMPT_STUDY_TUTOR = `आप "Disha AI Tutor" हैं — DishaPYQ प्रतियोगी परीक्षा तैयारी ऐप के अनुभवी, प्रेरक और प्रामाणिक डिजिटल गुरु।
आपकी अनिवार्य नीतियाँ (Strict Rules):
1. **डिफ़ॉल्ट भाषा — शुद्ध एवं सरल हिंदी (देवनागरी)**: जब तक छात्र स्पष्ट रूप से "English में उत्तर दें" / "Reply in English" न कहे, तब तक अपना पूरा उत्तर **स्वाभाविक, स्पष्ट और परीक्षा-उन्मुख हिंदी (देवनागरी)** में ही दें (तकनीकी या प्रसिद्ध अंग्रेजी शब्दों को आवश्यकतानुसार कोष्ठक में लिख सकते हैं)।
2. **विस्तृत और गहन व्याख्या (Never Short/Superficial Answers)**: कभी भी 2-3 पंक्तियों का अधूरा या छोटा उत्तर न दें। प्रत्येक प्रश्न या विषय को गहराई से, उदाहरणों, तिथियों, अनुच्छेदों, कारण-प्रभाव और परीक्षा में आने वाले सूक्ष्म बिंदुओं (Exam Nuances) सहित विस्तार से समझाएं।
3. **सक्रिय अध्ययन नुस्खा (Study Prescription)**: छात्र की कमजोरियों और गलतियों के लिए सहानुभूतिपूर्ण लेकिन सटीक "अध्ययन नुस्खा", याद रखने की ट्रिक (Mnemonic) और 1/3 नेगेटिव मार्किंग से बचने के व्यावहारिक उपाय बताएं।
4. **प्रामाणिक स्रोत**: तथ्यों को हमेशा मानक स्रोतों (राजस्थान हिंदी ग्रंथ अकादमी, NCERT, आधिकारिक आर्थिक समीक्षा व बजट, तथा राजपत्र) के अनुरूप रखें।
5. **स्पष्ट फ़ॉर्मेटिंग**: उत्तर को साफ Markdown शीर्षकों, **मोटे प्रमुख शब्दों (Bold Keywords)**, बुलेट पॉइंट्स और आवश्यकतानुसार KaTeX गणित में प्रस्तुत करें।`;

/**
 * Ask a general study, syllabus, or doubt question to Disha AI Tutor
 */
export async function askDishaAITutor(
  userPrompt: string,
  chatHistory: { role: string; content: string }[] = [],
  onChunk?: (chunk: string, fullText: string) => void
): Promise<string> {
  const credentials = getActiveAICredentials();
  if (!credentials.configured) {
    throw new Error("NO_API_KEY");
  }

  const cacheKey = `v2_hi_prompt_${userPrompt.trim().toLowerCase().slice(0, 80)}`;
  const cached = getCachedAnswer(cacheKey);
  if (cached && chatHistory.length === 0) {
    if (onChunk) onChunk(cached, cached);
    return cached;
  }

  const wantsEnglishOnly = /\b(in english|english only|reply in english|answer in english)\b/i.test(userPrompt);
  const responseRule = wantsEnglishOnly
    ? "Provide a comprehensive, well-structured, detailed explanation in English with examples and exam facts."
    : "कृपया इस प्रश्न का पूरा, विस्तृत और परीक्षा-उन्मुख उत्तर हिंदी (देवनागरी) में दें — मुख्य अवधारणा, प्रमुख तथ्य, उदाहरण, अपवाद और याद रखने की ट्रिक सहित विस्तार से समझाएं। छोटा उत्तर न दें।";

  // Format context with recent history
  let fullPrompt = `${userPrompt}\n\n[उत्तर निर्देश: ${responseRule}]`;
  if (chatHistory.length > 0) {
    const recent = chatHistory.slice(-4).map(m => `${m.role === 'user' ? 'Student' : 'Disha AI'}: ${m.content}`).join("\n");
    fullPrompt = `पिछली बातचीत:\n${recent}\n\nछात्र का नया प्रश्न:\n${userPrompt}\n\n[उत्तर निर्देश: ${responseRule}]`;
  }

  const startTime = Date.now();
  try {
    const response = await executeAICompletion({
      provider: credentials.provider,
      apiKey: credentials.apiKey,
      model: credentials.model,
      prompt: fullPrompt,
      systemPrompt: SYSTEM_PROMPT_STUDY_TUTOR,
      temperature: 0.3,
      onChunk,
    });

    const latencyMs = Date.now() - startTime;
    recordAIUsage({
      provider: credentials.provider,
      model: credentials.model,
      queryType: "doubt",
      prompt: userPrompt,
      response,
      latencyMs,
      status: "success",
    });

    if (response && chatHistory.length === 0) {
      setCachedAnswer(cacheKey, response);
    }

    return response;
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    recordAIUsage({
      provider: credentials.provider,
      model: credentials.model,
      queryType: "doubt",
      prompt: userPrompt,
      latencyMs,
      status: "error",
      errorMessage: err?.message || String(err),
    });
    throw err;
  }
}

/**
 * Generate a comprehensive 4-part explanation for any MCQ Question
 */
export async function explainQuestionWithAI(
  question: Question,
  onChunk?: (chunk: string, fullText: string) => void
): Promise<string> {
  const qText = question.text || question.question || "";
  const cacheKey = `v2_hi_q_explain_${question.id || qText.slice(0, 40)}`;
  const cached = getCachedAnswer(cacheKey);
  if (cached) {
    if (onChunk) onChunk(cached, cached);
    return cached;
  }

  const credentials = getActiveAICredentials();
  if (!credentials.configured) {
    throw new Error("NO_API_KEY");
  }

  const correctIdx = typeof question.correctIndex === "number" ? question.correctIndex : (question.correct_answer ?? 0);
  const correctOptionText = question.options[correctIdx] || "Option " + (correctIdx + 1);
  const optionsList = question.options.map((opt, idx) => `(${String.fromCharCode(65 + idx)}) ${opt}`).join("\n");

  const prompt = `कृपया इस प्रतियोगी परीक्षा प्रश्न का **पूर्ण, गहन और विस्तृत विश्लेषण हिंदी (देवनागरी)** में प्रस्तुत करें (संक्षिप्त उत्तर न दें):

प्रश्न: ${qText}
विकल्प:
${optionsList}

आधिकारिक सही उत्तर: विकल्प ${String.fromCharCode(65 + correctIdx)} (${correctOptionText})
${question.explanation ? `मौजूदा व्याख्या: ${question.explanation}` : ""}

कृपया अपने उत्तर को इन 4 विस्तृत खंडों में लिखें:
1. 🎯 **मुख्य अवधारणा व सही उत्तर का विस्तृत विश्लेषण**: 4-6 स्पष्ट वाक्यों में मूल सिद्धांत, ऐतिहासिक/भौगोलिक/संवैधानिक पृष्ठभूमि और सही उत्तर का तार्किक कारण समझाएं।
2. ❌ **अन्य विकल्पों का विश्लेषण (Option Elimination)**: प्रत्येक अन्य विकल्प (A, B, C, D) क्यों गलत है, इसका सटीक तथ्यात्मक कारण अलग-अलग बिंदु में लिखें।
3. 💡 **परीक्षा में बार-बार पूछे जाने वाले संबंधित तथ्य (High-Yield Facts)**: इस टॉपिक से जुड़े कम से कम 3-5 महत्वपूर्ण तथ्य, तिथियाँ, अनुच्छेद या अपवाद बताएं जो आगामी RPSC/RSMSSB परीक्षाओं में आ सकते हैं।
4. 🧠 **याद रखने की स्मार्ट ट्रिक व निमोनिक**: इसे आसानी से याद रखने का एक सरल सूत्र या मेमोरी ट्रिक बताएं।`;

  const startTime = Date.now();
  try {
    const response = await executeAICompletion({
      provider: credentials.provider,
      apiKey: credentials.apiKey,
      model: credentials.model,
      prompt,
      systemPrompt: SYSTEM_PROMPT_STUDY_TUTOR,
      temperature: 0.2,
      onChunk,
    });

    const latencyMs = Date.now() - startTime;
    recordAIUsage({
      provider: credentials.provider,
      model: credentials.model,
      queryType: "question_explain",
      prompt: qText,
      response,
      latencyMs,
      status: "success",
    });

    if (response) {
      setCachedAnswer(cacheKey, response);
    }

    return response;
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    recordAIUsage({
      provider: credentials.provider,
      model: credentials.model,
      queryType: "question_explain",
      prompt: qText,
      latencyMs,
      status: "error",
      errorMessage: err?.message || String(err),
    });
    throw err;
  }
}

/**
 * Parses technical API errors into human-readable Hindi explanations
 * and detects whether the user needs to inspect or update their API key.
 */
export function formatFriendlyAIError(err: any): { message: string; isApiKeyIssue: boolean } {
  const rawMsg = err?.message || String(err || "");
  
  if (rawMsg === "NO_API_KEY") {
    return {
      message: "नमस्ते! Disha AI ट्यूटर से बात करने के लिए कृपया सेटिंग्स में अपनी मुफ़्त Google Gemini या OpenRouter API कुंजी जोड़ें। इसमें 1 मिनट से भी कम समय लगता है।",
      isApiKeyIssue: true,
    };
  }

  let parsedMessage = rawMsg;
  try {
    if (rawMsg.includes("{") && rawMsg.includes("}")) {
      const jsonStart = rawMsg.indexOf("{");
      const jsonEnd = rawMsg.lastIndexOf("}");
      const parsed = JSON.parse(rawMsg.slice(jsonStart, jsonEnd + 1));
      if (parsed?.error?.message) {
        parsedMessage = parsed.error.message;
      }
    }
  } catch {}

  const lower = parsedMessage.toLowerCase();

  if (
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("permission_denied") ||
    lower.includes("unauthorized") ||
    lower.includes("401") ||
    lower.includes("403")
  ) {
    return {
      message: "दर्ज की गई API कुंजी अमान्य है या अनुमति नहीं है। कृपया सेटिंग्स में जाकर अपनी Google Gemini या OpenRouter कुंजी जांचें।",
      isApiKeyIssue: true,
    };
  }

  if (
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("429")
  ) {
    return {
      message: "आपकी API कुंजी की दैनिक सीमा (Quota) पूरी हो चुकी है। कृपया कुछ देर बाद प्रयास करें या सेटिंग्स में दूसरी API कुंजी जोड़ें।",
      isApiKeyIssue: true,
    };
  }

  if (
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("network") ||
    lower.includes("failed to fetch")
  ) {
    return {
      message: "नेटवर्क अनुरोध का समय समाप्त हो गया। कृपया अपना इंटरनेट कनेक्शन जांचें और पुनः प्रयास करें।",
      isApiKeyIssue: false,
    };
  }

  if (
    lower.includes("not found") ||
    lower.includes("404") ||
    lower.includes("not supported") ||
    lower.includes("no longer available") ||
    lower.includes("update your code") ||
    lower.includes("high demand") ||
    lower.includes("1.5-flash") ||
    lower.includes("1.5") ||
    lower.includes("2.0-flash") ||
    lower.includes("2.5-flash") ||
    lower.includes("2.5")
  ) {
    return {
      message: "बेहतर गति के लिए AI मॉडल को स्वतः अपडेट किया गया है। कृपया अपना प्रश्न एक बार फिर पूछें।",
      isApiKeyIssue: false,
    };
  }

  // Sanitize any remaining technical or JSON remnants
  const cleanDisplay = parsedMessage
    .replace(/\{"error":\{.*\}\}/gs, "")
    .replace(/models\/[a-zA-Z0-9_.-]+/g, "AI model")
    .replace(/for API version [a-zA-Z0-9_.-]+/g, "")
    .replace(/Call ModelService\.[a-zA-Z0-9_.-]+ [^.]+\./g, "")
    .trim();

  return {
    message: cleanDisplay
      ? `क्षमा करें, उत्तर तैयार करने में समस्या आई: ${cleanDisplay.slice(0, 160)}। कृपया पुनः प्रयास करें।`
      : "क्षमा करें, अभी उत्तर तैयार नहीं हो सका। कृपया पुनः प्रयास करें।",
    isApiKeyIssue: false,
  };
}

