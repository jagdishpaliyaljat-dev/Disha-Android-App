import { loadSettingsFromStorage, loadProgressFromStorage } from "./storage";
import { loadSmartTestHistory } from "./performanceStorage";
import { loadUserProfile } from "./userProfileStorage";
import { executeAICompletion, PROVIDER_RECOMMENDED_MODELS } from "./aiProviderService";
import { AIProvider, Chapter, ProgressStore, Question, Subject } from "../types";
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

  // 2. Secondary check: user custom keys even if aiMode was not explicitly switched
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

  // 3. Platform default: route via server-side /api/ai-proxy (never embeds secret API keys in client bundle)
  return {
    configured: true,
    provider: "gemini",
    apiKey: "__SERVER_PROXY__",
    model: "gemini-flash-lite-latest",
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
export interface StudentLiveDataInput {
  questions?: Question[];
  chapters?: Chapter[];
  subjects?: Subject[];
  progressStore?: ProgressStore;
}

/**
 * Builds a concise, real-time summary of the student's actual app activity
 * (profile, topic-wise accuracy, weak/strong topics, wrong questions, and recent tests)
 * so Disha AI responds using their personal live data.
 */
export function buildStudentLiveContext(liveData?: StudentLiveDataInput): string {
  try {
    const profile = loadUserProfile();
    const targetExam = profile?.targetExam || "Competitive Exams";
    const streak = (profile as any)?.streakDays || (profile as any)?.streak || 0;
    const progress = liveData?.progressStore || loadProgressFromStorage() || {};
    const chapters = liveData?.chapters || [];

    const topicNameMap = new Map<string, string>();
    chapters.forEach((ch) => {
      (ch.topics || []).forEach((t) => {
        if (t?.id) topicNameMap.set(t.id, (t as any).hindiName || (t as any).name || t.id);
      });
    });

    let totalPracticed = 0;
    let totalCorrect = 0;
    let totalWrong = 0;
    let totalBookmarks = 0;
    const topicStats: { name: string; attempted: number; accuracy: number }[] = [];

    for (const [topicId, tp] of Object.entries(progress)) {
      if (!tp) continue;
      const tpAny = tp as any;
      const attempted = Array.isArray(tpAny.attemptedIds) ? tpAny.attemptedIds.length : 0;
      const correct = Array.isArray(tpAny.correctIds) ? tpAny.correctIds.length : 0;
      const wrong = Array.isArray(tpAny.wrongIds) ? tpAny.wrongIds.length : 0;
      const bookmarks = Array.isArray(tpAny.bookmarkedIds) ? tpAny.bookmarkedIds.length : 0;
      totalPracticed += attempted;
      totalCorrect += correct;
      totalWrong += wrong;
      totalBookmarks += bookmarks;
      if (attempted > 0) {
        topicStats.push({
          name: topicNameMap.get(topicId) || topicId,
          attempted,
          accuracy: Math.round((correct / attempted) * 100),
        });
      }
    }

    const overallAccuracy = totalPracticed > 0 ? Math.round((totalCorrect / totalPracticed) * 100) : null;
    const weakTopics = [...topicStats]
      .filter((t) => t.attempted >= 2 && t.accuracy < 75)
      .sort((a, b) => a.accuracy - b.accuracy || b.attempted - a.attempted)
      .slice(0, 3);
    const strongTopics = [...topicStats]
      .filter((t) => t.attempted >= 2 && t.accuracy >= 75)
      .sort((a, b) => b.accuracy - a.accuracy)
      .slice(0, 3);

    const testHistory = loadSmartTestHistory()
      .filter((t) => t && t.status === "completed")
      .slice(-3)
      .reverse();

    const parts: string[] = [
      `लक्ष्य परीक्षा: ${targetExam}`,
      streak > 0 ? `स्ट्रीक: ${streak} दिन` : "",
      totalPracticed > 0
        ? `कुल अभ्यास: ${totalPracticed} प्रश्न (सही: ${totalCorrect}, गलत: ${totalWrong}, सटीकता: ${overallAccuracy}%, बुकमार्क: ${totalBookmarks})`
        : "अभी तक कोई MCQ अभ्यास डेटा दर्ज नहीं है",
      weakTopics.length > 0
        ? `कमज़ोर टॉपिक्स: ${weakTopics.map((t) => `${t.name} (${t.accuracy}%, ${t.attempted} Qs)`).join(", ")}`
        : "",
      strongTopics.length > 0
        ? `मज़बूत टॉपिक्स: ${strongTopics.map((t) => `${t.name} (${t.accuracy}%)`).join(", ")}`
        : "",
      testHistory.length > 0
        ? `हाल के टेस्ट: ${testHistory
            .map((t) => `${t.title || t.type} -> स्कोर ${t.score ?? 0}${t.maxScore ? `/${t.maxScore}` : ""}, सटीकता ${Math.round(t.accuracy || 0)}%${t.wrongAnswers !== undefined ? `, गलत ${t.wrongAnswers}` : ""}`)
            .join(" | ")}`
        : "",
    ].filter(Boolean);

    return `\n[छात्र का लाइव ऐप डेटा — ${parts.join(" ; ")}। यदि प्रश्न छात्र की परफॉर्मेंस, टेस्ट, कमज़ोरी या स्टडी प्लान से जुड़ा है, तो इसी वास्तविक डेटा का हवाला देकर व्यक्तिगत सलाह दें।]`;
  } catch {
    return "";
  }
}

export async function askDishaAITutor(
  userPrompt: string,
  chatHistory: { role: string; content: string }[] = [],
  onChunk?: (chunk: string, fullText: string) => void,
  liveData?: StudentLiveDataInput
): Promise<string> {
  const credentials = getActiveAICredentials();
  if (!credentials.configured) {
    throw new Error("NO_API_KEY");
  }

  const isPersonalQuery =
    /(मेरा|मेरी|मेरे|परफॉर्मेंस|कमज़ोर|कमजोर|टेस्ट|स्कोर|गलत|डेटा|प्रगति|सटीकता|रिवीजन|प्लान|my\b|performance|score|weak|test|mistake|progress|plan)/i.test(
      userPrompt
    );

  const cacheKey = `v2_hi_prompt_${userPrompt.trim().toLowerCase().slice(0, 80)}`;
  const cached = !isPersonalQuery ? getCachedAnswer(cacheKey) : null;
  if (cached && chatHistory.length === 0) {
    if (onChunk) onChunk(cached, cached);
    return cached;
  }

  const wantsEnglishOnly = /\b(in english|english only|reply in english|answer in english)\b/i.test(userPrompt);
  const responseRule = wantsEnglishOnly
    ? "Give a detailed explanation in English using clear bullet points, key exam facts, and 1 quick memory trick if helpful."
    : "कृपया इस प्रश्न का सटीक, परीक्षा-उन्मुख और विस्तृत उत्तर हिंदी (देवनागरी) में दें — मुख्य बिंदु (bullet points), ज़रूरी तथ्य और 1 आसान ट्रिक/उदाहरण शामिल करें। छोटा उत्तर न दें।";

  const studentContext = buildStudentLiveContext(liveData);

  // Format context with recent history
  let fullPrompt = `${userPrompt}${studentContext}\n\n[उत्तर निर्देश: ${responseRule}]`;
  if (chatHistory.length > 0) {
    const recent = chatHistory.slice(-4).map(m => `${m.role === 'user' ? 'Student' : 'Disha AI'}: ${m.content}`).join("\n");
    fullPrompt = `पिछली बातचीत:\n${recent}\n\nछात्र का नया प्रश्न:\n${userPrompt}${studentContext}\n\n[उत्तर निर्देश: ${responseRule}]`;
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
      timeoutMs: 30000,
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

    if (response && chatHistory.length === 0 && !isPersonalQuery) {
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
 * Parses technical AI errors into clean English UI explanations
 * and detects whether the user needs to sign in or inspect their API key.
 */
export function formatFriendlyAIError(err: any): {
  message: string;
  isApiKeyIssue: boolean;
  isAuthIssue?: boolean;
} {
  const rawMsg = err?.message || String(err || "");

  if (rawMsg === "NO_API_KEY") {
    return {
      message: "Add a free Google Gemini or OpenRouter API key in AI Settings to chat with Disha AI Tutor. Setup takes under 1 minute.",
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
    lower.includes("valid signed-in account required") ||
    lower.includes("signed-in account") ||
    lower.includes("sign in required") ||
    lower.includes("not authenticated") ||
    lower.includes("authentication required")
  ) {
    return {
      message: "Please sign in to your Disha account to use the cloud AI Tutor, or add your personal Gemini / OpenRouter API key in AI Settings.",
      isApiKeyIssue: true,
      isAuthIssue: true,
    };
  }

  if (
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("permission_denied") ||
    lower.includes("unauthorized") ||
    lower.includes("401") ||
    lower.includes("403")
  ) {
    return {
      message: "Your API key appears invalid or lacks permission. Please verify your Google Gemini or OpenRouter key in AI Settings.",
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
      message: "Daily API quota limit reached. Please retry shortly or add another personal API key in AI Settings.",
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
      message: "Network request timed out. Please check your internet connection and try again.",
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
      message: "The AI engine has been refreshed for better speed. Please ask your question again.",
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
      ? `Unable to generate a response right now: ${cleanDisplay.slice(0, 160)}. Please try again.`
      : "Unable to generate a response right now. Please try again.",
    isApiKeyIssue: false,
  };
}

