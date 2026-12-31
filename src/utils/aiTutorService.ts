import { loadProgressFromStorage } from "./storage";
import { loadPerformanceStore, loadSmartTestHistory } from "./performanceStorage";
import { loadUserProfile } from "./userProfileStorage";
import { executeAICompletion } from "./aiProviderService";
import { AIProvider, BookmarkReasonTag, Chapter, PerformanceStore, ProgressStore, Question, SmartTestRecord, Subject } from "../types";
import { recordAIUsage } from "./aiUsageTracker";
import {
  buildDishaUserSnapshot,
  formatSnapshotForPrompt,
  type DishaUserSnapshot,
} from "../services/dishaUserContextEngine";

export type TutorIntent =
  | "follow_up"
  | "study_plan"
  | "performance_review"
  | "weakness_fix"
  | "revision_due"
  | "doubt";

export interface ChatSuggestedAction {
  label: string;
  tab?: string;
  action?:
    | "watch_ad_reward"
    | "open_premium_modal"
    | "start_remedial_session"
    | "start_weak_topic_session"
    | "start_due_revision_session"
    | "start_fast_wrong_session"
    | "start_bookmark_tag_session"
    | "retry_last_prompt";
  topicId?: string;
  bookmarkTag?: BookmarkReasonTag;
}

export interface ChatFollowUpChip {
  label: string;
  prompt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
  suggestedAction?: ChatSuggestedAction;
  secondaryAction?: ChatSuggestedAction;
  followUpChips?: ChatFollowUpChip[];
  intent?: TutorIntent;
  retryPrompt?: string;
}

const AI_TUTOR_CACHE_KEY = "disha2020_ai_tutor_cache_v1";
const AI_TUTOR_HISTORY_PREFIX = "disha2020_ai_tutor_history_v1_";
const AI_TUTOR_PENDING_PROMPT_KEY = "disha2020_ai_tutor_pending_prompt_v1";

export function setPendingAITutorPrompt(prompt: string): void {
  try {
    if (typeof sessionStorage !== "undefined" && prompt.trim()) {
      sessionStorage.setItem(AI_TUTOR_PENDING_PROMPT_KEY, prompt.trim());
    }
  } catch {}
}

export function consumePendingAITutorPrompt(): string | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const val = sessionStorage.getItem(AI_TUTOR_PENDING_PROMPT_KEY);
    if (val) {
      sessionStorage.removeItem(AI_TUTOR_PENDING_PROMPT_KEY);
      return val;
    }
  } catch {}
  return null;
}

export function loadTutorChatHistory(userId?: string | null): ChatMessage[] {
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") return [];
    const key = `${AI_TUTOR_HISTORY_PREFIX}${userId || "guest"}`;
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-40) : [];
  } catch {
    return [];
  }
}

export function saveTutorChatHistory(messages: ChatMessage[], userId?: string | null): void {
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") return;
    const key = `${AI_TUTOR_HISTORY_PREFIX}${userId || "guest"}`;
    const clean = messages
      .filter((m) => m && !m.id.startsWith("ai_err_") && !m.id.startsWith("ai_limit_"))
      .slice(-40);
    localStorage.setItem(key, JSON.stringify(clean));
  } catch {}
}

export function clearTutorChatHistory(userId?: string | null): void {
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") return;
    localStorage.removeItem(`${AI_TUTOR_HISTORY_PREFIX}${userId || "guest"}`);
  } catch {}
}

function hashCacheKeyInput(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) + hash) ^ input.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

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
  // 100% Admin-panel managed server vault routing via Supabase `ai-gateway`.
  // User-supplied / local personal API keys are intentionally disabled on client apps.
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
2. **विस्तृत और गहन व्याख्या (Crisp & Exam-Focused)**: कभी भी 2-3 पंक्तियों का अधूरा या छोटा उत्तर न दें, लेकिन अनावश्यक लंबे निबंध भी न लिखें। लगभग 180-260 शब्दों में मुख्य बिंदु, ज़रूरी तिथियाँ/अनुच्छेद, उदाहरण और परीक्षा में आने वाले सूक्ष्म बिंदुओं (Exam Nuances) को तेज़ी से समझाएं।
3. **सक्रिय अध्ययन नुस्खा (Study Prescription)**: छात्र की कमजोरियों के लिए सटीक टिप, 1 याद रखने की ट्रिक (Mnemonic) और 1/3 नेगेटिव मार्किंग से बचने का उपाय दें।
4. **प्रामाणिक स्रोत**: तथ्यों को राजस्थान हिंदी ग्रंथ अकादमी, NCERT व आधिकारिक आर्थिक समीक्षा/बजट के अनुरूप रखें।
5. **स्पष्ट फ़ॉर्मेटिंग**: साफ Markdown शीर्षकों, **मोटे प्रमुख शब्दों (Bold Keywords)** और बुलेट पॉइंट्स का उपयोग करें।`;

/**
 * Ask a general study, syllabus, or doubt question to Disha AI Tutor
 */
export interface StudentLiveDataInput {
  questions?: Question[];
  chapters?: Chapter[];
  subjects?: Subject[];
  progressStore?: ProgressStore;
  performanceStore?: PerformanceStore;
  smartTestHistory?: SmartTestRecord[];
  snapshot?: DishaUserSnapshot;
}

/**
 * Expanded Hindi + Hinglish + English detector for personalized student-data queries.
 * Uses strict word boundaries for English tokens and requires personal markers on
 * generic nouns so factual questions like "explanation of Article 21",
 * "centimeter", "overdue bill", or "atomic test" stay non-personal and cacheable.
 */
export function isPersonalizedTutorQuery(prompt: string): boolean {
  const p = String(prompt || "").trim();
  return (
    /(मेरा|मेरी|मेरे|मुझे\s+(?:अपना|अपनी|मेरा|मेरी)|परफॉर्मेंस|कमज़ोर|कमजोर|मेरी\s+प्रगति|मेरी\s+सटीकता|मेरा\s+स्कोर|मेरा\s+टेस्ट|गलत\s+प्रश्न|रिवीजन\s+प्लान|स्टडी\s+प्लान|आज\s+क्या\s+पढ|आज\s+क्या\s+पढ़|मेरी\s+तैयारी|मेरी\s+स्पीड|मेरा\s+बुकमार्क|ड्यू\s+रिवी|मेरी\s+स्ट्रीक|मेरा\s+लक्ष्य|मेरी\s+गलत|पोस्टमॉर्टम)/i.test(p) ||
    /\b(my\s+(?:performance|score|weak\w*|test\w*|mistake\w*|progress|plan|speed|time|streak|goal|target|bookmark\w*|revision|due|data|accuracy)|mera\s+(?:score|test|data|plan|goal|target|streak|syllabus|revision|weak|mistake|progress|speed|bookmark)|meri\s+(?:performance|tayari|galti|mistake|speed|accuracy|progress|weakness)|mere\s+(?:weak|wrong|galat|due|bookmark\w*|mistake\w*|test\w*|score)|aaj\s+kya\s+padh\w*|next\s+step|study\s+plan|due\s+today|due\s+revision|fast\s+mistake\w*|repeat\s+mistake\w*|bar\s+bar\s+galat|weak\s+topics?|last\s+test|confusing\s+bookmark\w*|silly\s+mistake\w*)\b/i.test(p)
  );
}

/**
 * Lightweight deterministic intent classifier for Disha AI chat prompts.
 */
export function classifyTutorIntent(prompt: string): TutorIntent {
  const trimmed = String(prompt || "").trim();
  // Restrict follow_up to explicit continuation commands or short contextual prompts
  // so standalone questions like "अनुच्छेद 370 को संक्षेप में समझाओ" stay "doubt".
  if (
    /^(continue|aage|आगे|aur\s*batao|और\s*बताओ|keep\s*going|next|complete\s*it|short\s*me|संक्षेप\s*में|example\s*do|उदाहरण\s*दो|trick\s*batao|ट्रिक\s*बताओ)[.!?।]*$/i.test(trimmed) ||
    /^(?:इसी|इसका|इसकी|इसके|same\s+topic|this\s+topic)(?:\s|$).*(?:ट्रिक|trick|उदाहरण|example|संक्षेप|short|प्रश्न|mcq|quiz)/i.test(trimmed) ||
    /\b(quiz\s+me|3\s+quick\s+(?:practice\s+)?qs)\b/i.test(trimmed)
  ) {
    return "follow_up";
  }
  if (/(स्टडी\s+प्लान|रिवीजन\s+प्लान|रिविजन\s+प्लान|टाइम-?टेबल|आज\s+क्या\s+पढ|आज\s+क्या\s+पढ़|7-?day|aaj\s+kya\s+padh|\b(?:study|revision|7-?day|fix)\s+plan\b|\btimetable\b|\bmy\s+schedule\b|\bdaily\s+goal\b)/i.test(trimmed)) {
    return "study_plan";
  }
  if (/(ड्यू\s+रिवी|रिवीज़न\s+ड्यू|मेरे\s+.*बुकमार्क|मैंने\s+.*बुकमार्क|\bdue\s+(?:today|revision|questions?)\b|\bmy\s+bookmarks?\b|\bmug[\s-]?up\b|\bconfusing\s+(?:bookmark\w*|saved|questions?|pair)\b)/i.test(trimmed)) {
    return "revision_due";
  }
  if (/(पोस्टमॉर्टम|कमज़ोर\s+टॉपिक|कमजोर\s+टॉपिक|जल्दबाज़|जल्दबाज|बार-बार\s+गलत|स्लो\s+रिकॉल|मेरी\s+गलत|मेरे\s+गलत|\b(?:weak\s+topics?|fast\s+mistakes?|fast\s+wrongs?|slow\s+recall|repeat\s+wrongs?|my\s+mistakes?|meri\s+fast\s+mistakes?|weakness\s+postmortem|negative\s+marking\s+bleed)\b)/i.test(trimmed)) {
    return "weakness_fix";
  }
  if (/(मेरी\s+परफॉर्मेंस|मेरा\s+स्कोर|पिछले\s+टेस्ट|मेरे\s+.*टेस्ट|मेरी\s+प्रगति|मेरी\s+सटीकता|मेरी\s+स्ट्रीक|\b(?:my\s+performance|mera\s+score|my\s+score|my\s+progress|last\s+test|recent\s+test|my\s+accuracy|my\s+streak|score\s+trend)\b)/i.test(trimmed)) {
    return "performance_review";
  }
  return "doubt";
}

/**
 * Builds zero-API-cost, Hinglish/English-mix follow-up suggestion chips after an AI reply.
 */
export function buildSuggestedFollowUps(
  intent: TutorIntent,
  snapshot: DishaUserSnapshot | null,
  lastUserPrompt: string
): ChatFollowUpChip[] {
  const chips: ChatFollowUpChip[] = [];
  const wantsEnglish = /\b(in english|english only|reply in english|answer in english|english me(?:in)?\s*(?:batao|samjhao|do|reply|answer|likho)?)\b/i.test(lastUserPrompt);

  if (intent === "performance_review" || intent === "weakness_fix") {
    const nextWeak = snapshot?.criticalWeakTopics[1] || snapshot?.criticalWeakTopics[0] || snapshot?.borderlineTopics[0];
    if (nextWeak) {
      chips.push({
        label: `Tricks for ${nextWeak.name}`,
        prompt: `मेरे "${nextWeak.name}" टॉपिक के लिए 3 आसान याद रखने की ट्रिक्स और मुख्य परीक्षा तथ्य बताएं।`,
      });
    }
    if (snapshot && snapshot.dueTodayCount > 0) {
      chips.push({
        label: `Due Revision Plan (${snapshot.dueTodayCount})`,
        prompt: `मेरे आज ${snapshot.dueTodayCount} प्रश्न ड्यू हैं। इन्हें कम समय में कैसे रिवाइज करूँ?`,
      });
    }
    chips.push({
      label: "7-Day Fix Plan",
      prompt: "मेरे मौजूदा डेटा और कमज़ोर टॉपिक्स के आधार पर अगले 7 दिन का स्मार्ट रिविजन प्लान बनाइए।",
    });
  } else if (intent === "study_plan" || intent === "revision_due") {
    chips.push({
      label: "Negative Marking Tips",
      prompt: "1/3 नेगेटिव मार्किंग और Option E को स्मार्टली कैसे हैंडल करूँ?",
    });
    if (snapshot && snapshot.fastWrongCount > 0) {
      chips.push({
        label: `Fix Fast Mistakes (${snapshot.fastWrongCount})`,
        prompt: `मेरे ${snapshot.fastWrongCount} प्रश्न 10 सेकंड से कम में गलत हुए हैं। जल्दबाज़ी रोकने के उपाय बताएं।`,
      });
    }
    chips.push({
      label: "Quiz Me (3 Qs)",
      prompt: "मेरे कमज़ोर टॉपिक से 3 छोटे अभ्यास प्रश्न (उत्तर के बिना) पूछें, फिर मेरे जवाब जाँचें।",
    });
  } else {
    chips.push({
      label: "Short Trick Batao",
      prompt: "इसी विषय को याद रखने की 1 सबसे आसान शॉर्ट ट्रिक और मुख्य तथ्य संक्षेप में बताएं।",
    });
    chips.push({
      label: "3 Quick Practice Qs",
      prompt: "इसी टॉपिक पर RPSC/RSMSSB स्तर के 3 महत्वपूर्ण प्रश्न अभ्यास के लिए पूछें।",
    });
    if (!wantsEnglish) {
      chips.push({
        label: "In English",
        prompt: "Explain the same topic concisely in English with bullet points.",
      });
    }
  }

  return chips.slice(0, 3);
}

/**
 * Builds a concise, real-time summary of the student's actual app activity
 * (profile, speed/accuracy performance, spaced-repetition due items, bookmark
 * reason tags, topic-wise accuracy, repeat wrong questions, and recent tests)
 * so Disha AI responds using their personal live data.
 */
export function buildStudentLiveContext(liveData?: StudentLiveDataInput): string {
  try {
    if (liveData?.snapshot) {
      return formatSnapshotForPrompt(liveData.snapshot, "full");
    }
    const profile = loadUserProfile();
    const progress = liveData?.progressStore || loadProgressFromStorage() || {};
    const perfStore = liveData?.performanceStore || loadPerformanceStore();
    const testHistory = liveData?.smartTestHistory || loadSmartTestHistory();
    const snapshot = buildDishaUserSnapshot({
      questions: liveData?.questions,
      chapters: liveData?.chapters,
      subjects: liveData?.subjects,
      progressStore: progress,
      performanceStore: perfStore,
      smartTestHistory: testHistory,
      profile,
    });
    return formatSnapshotForPrompt(snapshot, "full");
  } catch {
    return "";
  }
}

export async function askDishaAITutor(
  userPrompt: string,
  chatHistory: { role: string; content: string }[] = [],
  onChunk?: (chunk: string, fullText: string) => void,
  liveData?: StudentLiveDataInput,
  signal?: AbortSignal
): Promise<string> {
  const credentials = getActiveAICredentials();
  if (!credentials.configured) {
    throw new Error("NO_API_KEY");
  }

  const intent = classifyTutorIntent(userPrompt);
  const isPersonalQuery = isPersonalizedTutorQuery(userPrompt) || intent !== "doubt";

  let activeTargetExam = "";
  try {
    activeTargetExam = String(liveData?.snapshot?.targetExam || loadUserProfile()?.targetExam || "").trim();
  } catch {
    activeTargetExam = "";
  }
  const examSlug = activeTargetExam.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, "_").slice(0, 32) || "general";

  const normalizedPrompt = userPrompt.trim().toLowerCase().replace(/\s+/g, " ");
  const cacheKey = `v4_hi_${examSlug}_${normalizedPrompt.slice(0, 60)}_${hashCacheKeyInput(normalizedPrompt)}`;
  const cached = !isPersonalQuery && chatHistory.length === 0 ? getCachedAnswer(cacheKey) : null;
  if (cached && chatHistory.length === 0) {
    if (onChunk) onChunk(cached, cached);
    return cached;
  }

  const wantsEnglishOnly = /\b(in english|english only|reply in english|answer in english|english me(?:in)?\s*(?:batao|samjhao|do|reply|answer|likho)?)\b/i.test(userPrompt);
  const intentNuance =
    intent === "study_plan"
      ? " दिन-वार या चरण-वार व्यावहारिक टाइम-टेबल और ड्यू रिवीज़न को प्राथमिकता दें।"
      : intent === "performance_review"
        ? " वास्तविक आँकड़ों (सटीकता, ट्रेंड, तेज़ गलतियाँ, स्लो रिकॉल) का हवाला देकर सटीक विश्लेषण दें।"
        : intent === "weakness_fix"
          ? " सबसे पहले सबसे गंभीर कमज़ोरी, फिर 1 त्वरित सुधार कदम और याद रखने की ट्रिक दें।"
          : intent === "revision_due"
            ? " ड्यू प्रश्नों और बुकमार्क कारणों के हिसाब से प्राथमिकता क्रम बताएं।"
            : intent === "follow_up"
              ? " पिछली बात को दोहराए बिना सीधे वहीं से आगे बढ़ाएं या माँगा गया उदाहरण/ट्रिक दें।"
              : "";

  const responseRule = wantsEnglishOnly
    ? "Give a detailed explanation in English (around 160-240 words) using crisp bullet points, key exam facts, and 1 quick memory trick."
    : `कृपया इस प्रश्न का सटीक, परीक्षा-उन्मुख और तेज़ उत्तर हिंदी (देवनागरी) में 180-260 शब्दों के भीतर दें — स्पष्ट बुलेट पॉइंट्स, ज़रूरी तथ्य और 1 आसान ट्रिक/उदाहरण शामिल करें। छोटा उत्तर न दें।${intentNuance}`;

  let studentContext = "";
  try {
    if (isPersonalQuery) {
      studentContext = buildStudentLiveContext(liveData);
    } else if (activeTargetExam) {
      // Cacheable general doubts only receive targetExam (never per-user accuracy/weakness stats),
      // and cacheKey is scoped by targetExam so answers never leak across users or exams.
      studentContext = `\n[लक्ष्य परीक्षा: ${activeTargetExam}]`;
    }
  } catch {
    studentContext = "";
  }

  // Adaptive compact history: preserve a longer tail of the last assistant reply on
  // follow-up/"continue" prompts while keeping normal doubt prompts ultra-fast.
  let fullPrompt = `${userPrompt}${studentContext}\n\n[उत्तर निर्देश: ${responseRule}]`;
  if (chatHistory.length > 0) {
    const isFollowUp = intent === "follow_up";
    const recentSlice = chatHistory.slice(-2);
    const recent = recentSlice
      .map((m) => {
        const trimmed =
          isFollowUp && m.role !== "user"
            ? String(m.content || "").slice(-1200)
            : String(m.content || "").slice(0, 500);
        return `${m.role === "user" ? "Student" : "Disha AI"}: ${trimmed}`;
      })
      .join("\n");
    fullPrompt = `पिछली बातचीत:\n${recent}\n\nछात्र का नया प्रश्न:\n${userPrompt}${studentContext}\n\n[उत्तर निर्देश: ${responseRule}]`;
  }

  const startTime = Date.now();
  let resolvedMeta: { provider?: string; model?: string; usage?: { inputTokens?: number; outputTokens?: number }; serverTelemetryLogged?: boolean; firstTokenMs?: number | null; attempts?: number | null } = {};
  try {
    const response = await executeAICompletion({
      provider: credentials.provider,
      apiKey: credentials.apiKey,
      model: credentials.model,
      prompt: fullPrompt,
      systemPrompt: SYSTEM_PROMPT_STUDY_TUTOR,
      temperature: 0.3,
      queryType: "doubt",
      timeoutMs: 30000,
      maxOutputTokens: 1200,
      signal,
      onChunk,
      onMetadata: (m) => {
        resolvedMeta = m;
      },
    });

    const latencyMs = Date.now() - startTime;
    recordAIUsage({
      provider: resolvedMeta.provider || credentials.provider,
      model: resolvedMeta.model || credentials.model,
      queryType: "doubt",
      prompt: userPrompt,
      response,
      inputTokens: resolvedMeta.usage?.inputTokens,
      outputTokens: resolvedMeta.usage?.outputTokens,
      latencyMs,
      firstTokenMs: resolvedMeta.firstTokenMs ?? null,
      attempts: resolvedMeta.attempts ?? null,
      status: "success",
      skipCloudInsert: Boolean(resolvedMeta.serverTelemetryLogged),
    });

    if (response && chatHistory.length === 0 && !isPersonalQuery) {
      setCachedAnswer(cacheKey, response);
    }

    return response;
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    const isAborted = err?.name === "AbortError" || /aborted/i.test(String(err?.message || ""));
    if (!isAborted) {
      recordAIUsage({
        provider: resolvedMeta.provider || credentials.provider,
        model: resolvedMeta.model || credentials.model,
        queryType: "doubt",
        prompt: userPrompt,
        latencyMs,
        firstTokenMs: resolvedMeta.firstTokenMs ?? null,
        attempts: resolvedMeta.attempts ?? null,
        status: "error",
        errorMessage: err?.message || String(err),
        skipCloudInsert: Boolean(resolvedMeta.serverTelemetryLogged),
      });
    }
    throw err;
  }
}

/**
 * Generate a comprehensive 4-part explanation for any MCQ Question
 */
export async function explainQuestionWithAI(
  question: Question,
  onChunk?: (chunk: string, fullText: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const qText = question.text || question.question || "";
  const cacheKey = `v2_hi_q_explain_${question.id || `${qText.slice(0, 40)}_${hashCacheKeyInput(qText)}`}`;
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
  let resolvedMeta: { provider?: string; model?: string; usage?: { inputTokens?: number; outputTokens?: number }; serverTelemetryLogged?: boolean; firstTokenMs?: number | null; attempts?: number | null } = {};
  try {
    const response = await executeAICompletion({
      provider: credentials.provider,
      apiKey: credentials.apiKey,
      model: credentials.model,
      prompt,
      systemPrompt: SYSTEM_PROMPT_STUDY_TUTOR,
      temperature: 0.2,
      queryType: "question_explain",
      timeoutMs: 30000,
      maxOutputTokens: 1800,
      signal,
      onChunk,
      onMetadata: (m) => {
        resolvedMeta = m;
      },
    });

    const latencyMs = Date.now() - startTime;
    recordAIUsage({
      provider: resolvedMeta.provider || credentials.provider,
      model: resolvedMeta.model || credentials.model,
      queryType: "question_explain",
      prompt: qText,
      response,
      inputTokens: resolvedMeta.usage?.inputTokens,
      outputTokens: resolvedMeta.usage?.outputTokens,
      latencyMs,
      firstTokenMs: resolvedMeta.firstTokenMs ?? null,
      attempts: resolvedMeta.attempts ?? null,
      status: "success",
      skipCloudInsert: Boolean(resolvedMeta.serverTelemetryLogged),
    });

    if (response) {
      setCachedAnswer(cacheKey, response);
    }

    return response;
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    const isAborted = err?.name === "AbortError" || /aborted/i.test(String(err?.message || ""));
    if (!isAborted) {
      recordAIUsage({
        provider: resolvedMeta.provider || credentials.provider,
        model: resolvedMeta.model || credentials.model,
        queryType: "question_explain",
        prompt: qText,
        latencyMs,
        firstTokenMs: resolvedMeta.firstTokenMs ?? null,
        attempts: resolvedMeta.attempts ?? null,
        status: "error",
        errorMessage: err?.message || String(err),
        skipCloudInsert: Boolean(resolvedMeta.serverTelemetryLogged),
      });
    }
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
      message: "Disha AI Tutor is currently unavailable while the admin configures AI keys. Please try again shortly.",
      isApiKeyIssue: false,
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

  if (err?.name === "AbortError" || lower.includes("aborted") || lower.includes("request aborted")) {
    return {
      message: "Response generation was stopped.",
      isApiKeyIssue: false,
    };
  }

  if (
    lower.includes("daily_limit_exceeded") ||
    lower.includes("monthly_limit_exceeded") ||
    lower.includes("locked_premium_only") ||
    lower.includes("quota limit reached") ||
    lower.includes("दैनिक सीमा") ||
    lower.includes("मासिक सीमा")
  ) {
    return {
      message: "Daily free AI doubt limit reached. Upgrade to Disha VIP Pass or watch a short ad for bonus doubts.",
      isApiKeyIssue: false,
    };
  }

  if (
    lower.includes("valid signed-in account required") ||
    lower.includes("signed-in account") ||
    lower.includes("sign in required") ||
    lower.includes("not authenticated") ||
    lower.includes("authentication required")
  ) {
    return {
      message: "Please sign in to your Disha account to chat with Disha AI Tutor.",
      isApiKeyIssue: false,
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
      message: "AI service authorization failed. Please sign in again or try after a short while.",
      isApiKeyIssue: false,
    };
  }

  if (
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("429")
  ) {
    return {
      message: "Disha AI Tutor is receiving high traffic right now. Please try again in a moment.",
      isApiKeyIssue: false,
    };
  }

  if (
    lower.includes("all configured ai keys are currently unavailable") ||
    lower.includes("temporarily_unavailable")
  ) {
    return {
      message: "Disha AI Tutor is temporarily busy. Please try again in a few seconds.",
      isApiKeyIssue: false,
    };
  }

  if (
    lower.includes("ai gateway") ||
    lower.includes("aborterror") ||
    lower.includes("request aborted") ||
    lower.includes("signal timed out") ||
    lower.includes("upstream ai") ||
    lower.includes("gemini timed out") ||
    lower.includes("openrouter request timed out") ||
    lower.includes("groq request timed out") ||
    lower.includes("openai request timed out") ||
    lower.includes("claude request timed out")
  ) {
    return {
      message: "AI response timed out while generating your answer. Please tap Send to try again.",
      isApiKeyIssue: false,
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
    /gemini[- ]?(1\.5|2\.0|2\.5)\b/i.test(lower)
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

