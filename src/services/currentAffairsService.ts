import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { withTimeout, ADMIN_FETCH_TIMEOUT_MS } from "../utils/timeoutRace";

async function awaitWithTimeout<T>(query: PromiseLike<T>, label: string): Promise<T> {
  const result = await withTimeout(query, ADMIN_FETCH_TIMEOUT_MS);
  if (result === null) {
    throw new Error(`Timed out loading ${label}. Please check your internet and try again.`);
  }
  return result;
}
import { Question } from "../types";

export interface CAChapter {
  id: string;
  title: string;
  description: string;
  month_tag: string;
  display_order: number;
  is_published: boolean;
  created_at?: string;
}

export interface CATopic {
  id: string;
  chapter_id: string;
  title: string;
  description: string;
  display_order: number;
  is_published: boolean;
  created_at?: string;
}

export interface CASubTopic {
  id: string;
  topic_id: string;
  title: string;
  summary: string;
  pdf_drive_url: string;
  pdf_title: string;
  display_order: number;
  is_published: boolean;
  created_at?: string;
}

export interface CAMcq {
  id: string;
  subtopic_id: string;
  question: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: "A" | "B" | "C" | "D";
  explanation: string;
  exam_tag: string;
  display_order: number;
  created_at?: string;
}

/**
 * Extracts Google Drive file ID from share/view/open/uc URLs and returns an embeddable
 * in-app preview URL (`/preview`), or null if invalid.
 */
export function toGoogleDrivePreviewUrl(rawUrl: string): string | null {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return null;

  // Match /file/d/<ID>/...
  const fileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch?.[1]) {
    return `https://drive.google.com/file/d/${fileMatch[1]}/preview`;
  }

  // Match ?id=<ID> or &id=<ID>
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch?.[1] && trimmed.includes("drive.google.com")) {
    return `https://drive.google.com/file/d/${idMatch[1]}/preview`;
  }

  // Direct drive file ID fallback (25+ chars alphanumeric/dash/underscore)
  if (/^[a-zA-Z0-9_-]{20,}$/.test(trimmed)) {
    return `https://drive.google.com/file/d/${trimmed}/preview`;
  }

  return null;
}

export function mapCAMcqsToSessionQuestions(mcqs: CAMcq[], subTopicTitle: string): Question[] {
  const optionOrder = ["A", "B", "C", "D"] as const;
  return mcqs.map((m) => {
    const idx = Math.max(0, optionOrder.indexOf(m.correct_option));
    return {
      id: `ca_${m.id}`,
      chapterId: m.subtopic_id,
      topicId: m.subtopic_id,
      text: m.question,
      question: m.question,
      options: [m.option_a, m.option_b, m.option_c, m.option_d],
      correctIndex: idx,
      correctAnswer: optionOrder[idx],
      explanation: m.explanation || "",
      exam: m.exam_tag || subTopicTitle || "Current Affairs",
      examName: m.exam_tag || subTopicTitle || "Current Affairs",
      examSource: m.exam_tag || subTopicTitle || "Current Affairs",
    };
  });
}

// ── Egress optimization: 5-min in-memory TTL cache + slim projections ──────
const CA_CACHE_TTL_MS = 5 * 60_000;
const CA_CHAPTER_COLS = "id,title,description,month_tag,display_order,is_published,created_at";
const CA_TOPIC_COLS = "id,chapter_id,title,description,display_order,is_published,created_at";
const CA_SUBTOPIC_COLS = "id,topic_id,title,summary,pdf_drive_url,pdf_title,display_order,is_published,created_at";
const CA_MCQ_COLS = "id,subtopic_id,question,option_a,option_b,option_c,option_d,correct_option,explanation,exam_tag,display_order,created_at";

const caCache = new Map<string, { at: number; data: any }>();
const caInFlight = new Map<string, Promise<any>>();

function getCachedCA<T>(key: string): T | null {
  const entry = caCache.get(key);
  if (entry && Date.now() - entry.at < CA_CACHE_TTL_MS) return entry.data as T;
  return null;
}

function invalidateCACache(prefix?: string): void {
  if (!prefix) {
    caCache.clear();
    return;
  }
  for (const k of Array.from(caCache.keys())) {
    if (k.startsWith(prefix)) caCache.delete(k);
  }
}

async function fetchCachedCA<T>(key: string, loader: () => Promise<T>, skipCache: boolean): Promise<T> {
  if (!skipCache) {
    const hit = getCachedCA<T>(key);
    if (hit !== null) return hit;
    const inflight = caInFlight.get(key);
    if (inflight) return inflight as Promise<T>;
  }
  const promise = loader()
    .then((data) => {
      if (!skipCache) caCache.set(key, { at: Date.now(), data });
      return data;
    })
    .finally(() => {
      caInFlight.delete(key);
    });
  if (!skipCache) caInFlight.set(key, promise);
  return promise;
}

// ── Chapters ────────────────────────────────────────────────────────────────

export async function fetchCAChapters(includeUnpublished = false): Promise<CAChapter[]> {
  if (!isSupabaseConfigured()) return [];
  return fetchCachedCA<CAChapter[]>(
    "chapters:pub",
    async () => {
      let q = supabase
        .from("current_affairs_chapters")
        .select(CA_CHAPTER_COLS)
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (!includeUnpublished) q = q.eq("is_published", true);
      const { data, error } = await awaitWithTimeout(q, "Current Affairs chapters");
      if (error) throw error;
      return (data || []) as CAChapter[];
    },
    includeUnpublished
  );
}

export async function upsertCAChapter(
  payload: Partial<CAChapter> & { title: string }
): Promise<CAChapter> {
  const { data, error } = await supabase
    .from("current_affairs_chapters")
    .upsert({
      ...(payload.id ? { id: payload.id } : {}),
      title: payload.title.trim(),
      description: (payload.description || "").trim(),
      month_tag: (payload.month_tag || "").trim(),
      display_order: Number(payload.display_order ?? 0),
      is_published: payload.is_published ?? true,
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();
  if (error) throw error;
  invalidateCACache("chapters:");
  return data as CAChapter;
}

export async function deleteCAChapter(id: string): Promise<void> {
  const { error } = await supabase.from("current_affairs_chapters").delete().eq("id", id);
  if (error) throw error;
  invalidateCACache();
}

// ── Topics ──────────────────────────────────────────────────────────────────

export async function fetchCATopics(chapterId: string, includeUnpublished = false): Promise<CATopic[]> {
  if (!isSupabaseConfigured()) return [];
  return fetchCachedCA<CATopic[]>(
    `topics:${chapterId}`,
    async () => {
      let q = supabase
        .from("current_affairs_topics")
        .select(CA_TOPIC_COLS)
        .eq("chapter_id", chapterId)
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (!includeUnpublished) q = q.eq("is_published", true);
      const { data, error } = await awaitWithTimeout(q, "Current Affairs topics");
      if (error) throw error;
      return (data || []) as CATopic[];
    },
    includeUnpublished
  );
}

export async function upsertCATopic(
  payload: Partial<CATopic> & { chapter_id: string; title: string }
): Promise<CATopic> {
  const { data, error } = await supabase
    .from("current_affairs_topics")
    .upsert({
      ...(payload.id ? { id: payload.id } : {}),
      chapter_id: payload.chapter_id,
      title: payload.title.trim(),
      description: (payload.description || "").trim(),
      display_order: Number(payload.display_order ?? 0),
      is_published: payload.is_published ?? true,
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();
  if (error) throw error;
  invalidateCACache(`topics:${payload.chapter_id}`);
  return data as CATopic;
}

export async function deleteCATopic(id: string): Promise<void> {
  const { error } = await supabase.from("current_affairs_topics").delete().eq("id", id);
  if (error) throw error;
  invalidateCACache();
}

// ── Sub-Topics ──────────────────────────────────────────────────────────────

export async function fetchCASubTopics(topicId: string, includeUnpublished = false): Promise<CASubTopic[]> {
  if (!isSupabaseConfigured()) return [];
  return fetchCachedCA<CASubTopic[]>(
    `subtopics:${topicId}`,
    async () => {
      let q = supabase
        .from("current_affairs_subtopics")
        .select(CA_SUBTOPIC_COLS)
        .eq("topic_id", topicId)
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (!includeUnpublished) q = q.eq("is_published", true);
      const { data, error } = await awaitWithTimeout(q, "Current Affairs sub-topics");
      if (error) throw error;
      return (data || []) as CASubTopic[];
    },
    includeUnpublished
  );
}

export async function upsertCASubTopic(
  payload: Partial<CASubTopic> & { topic_id: string; title: string }
): Promise<CASubTopic> {
  const { data, error } = await supabase
    .from("current_affairs_subtopics")
    .upsert({
      ...(payload.id ? { id: payload.id } : {}),
      topic_id: payload.topic_id,
      title: payload.title.trim(),
      summary: (payload.summary || "").trim(),
      pdf_drive_url: (payload.pdf_drive_url || "").trim(),
      pdf_title: (payload.pdf_title || "").trim(),
      display_order: Number(payload.display_order ?? 0),
      is_published: payload.is_published ?? true,
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();
  if (error) throw error;
  invalidateCACache(`subtopics:${payload.topic_id}`);
  return data as CASubTopic;
}

export async function deleteCASubTopic(id: string): Promise<void> {
  const { error } = await supabase.from("current_affairs_subtopics").delete().eq("id", id);
  if (error) throw error;
  invalidateCACache();
}

// ── MCQs ────────────────────────────────────────────────────────────────────

export async function fetchCAMcqs(subtopicId: string): Promise<CAMcq[]> {
  if (!isSupabaseConfigured()) return [];
  return fetchCachedCA<CAMcq[]>(
    `mcqs:${subtopicId}`,
    async () => {
      const { data, error } = await awaitWithTimeout(
        supabase
          .from("current_affairs_mcqs")
          .select(CA_MCQ_COLS)
          .eq("subtopic_id", subtopicId)
          .order("display_order", { ascending: true })
          .order("created_at", { ascending: true }),
        "Current Affairs MCQs"
      );
      if (error) throw error;
      return (data || []) as CAMcq[];
    },
    false
  );
}

export async function createCAMcq(
  payload: Omit<CAMcq, "id" | "created_at">
): Promise<CAMcq> {
  const { data, error } = await supabase
    .from("current_affairs_mcqs")
    .insert({
      subtopic_id: payload.subtopic_id,
      question: payload.question.trim(),
      option_a: payload.option_a.trim(),
      option_b: payload.option_b.trim(),
      option_c: payload.option_c.trim(),
      option_d: payload.option_d.trim(),
      correct_option: payload.correct_option,
      explanation: (payload.explanation || "").trim(),
      exam_tag: (payload.exam_tag || "Current Affairs").trim(),
      display_order: Number(payload.display_order ?? 0),
    })
    .select()
    .single();
  if (error) throw error;
  invalidateCACache(`mcqs:${payload.subtopic_id}`);
  return data as CAMcq;
}

export async function deleteCAMcq(id: string): Promise<void> {
  const { error } = await supabase.from("current_affairs_mcqs").delete().eq("id", id);
  if (error) throw error;
  invalidateCACache("mcqs:");
}
