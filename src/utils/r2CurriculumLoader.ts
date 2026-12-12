/**
 * Cloudflare R2 / CDN Topic-Wise Curriculum & MCQ Loader
 * Fetches lightweight manifest.json, curriculum.json, and per-topic JSON chunks
 * from VITE_CURRICULUM_CDN_URL (zero Supabase Postgres read load).
 */

export interface R2Manifest {
  version: number;
  generatedAt: string;
  totalQuestions: number;
  curriculumHash: string;
  topicHashes: Record<string, string>;
}

const DEFAULT_R2_CDN_URL = 'https://pub-951edd48de0a4ac8ae0aea0bd698cf77.r2.dev';

const CDN_BASE =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_CURRICULUM_CDN_URL) ||
  (typeof process !== 'undefined' && process.env?.VITE_CURRICULUM_CDN_URL) ||
  DEFAULT_R2_CDN_URL;

export function isR2CurriculumEnabled(): boolean {
  return Boolean(CDN_BASE && /^https?:\/\//i.test(CDN_BASE.trim()));
}

function buildCdnUrl(path: string): string {
  const base = CDN_BASE.trim().replace(/\/+$/, '');
  const cleanPath = path.replace(/^\/+/, '');
  return `${base}/${cleanPath}`;
}

async function fetchCdnJson<T>(path: string, timeoutMs = 8000): Promise<T | null> {
  if (!isR2CurriculumEnabled()) return null;
  try {
    const res = await fetch(buildCdnUrl(path), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(timeoutMs)
        : undefined,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function fetchR2Manifest(): Promise<R2Manifest | null> {
  return fetchCdnJson<R2Manifest>('manifest.json', 6000);
}

export async function fetchR2Curriculum(): Promise<{
  subjects: any[];
  chapters: any[];
  topics: any[];
  subtopics: any[];
} | null> {
  return fetchCdnJson('curriculum.json', 8000);
}

export async function fetchR2TopicQuestions(topicId: string): Promise<any[] | null> {
  if (!topicId) return null;
  const data = await fetchCdnJson<{ questions?: any[] }>(
    `topics/${encodeURIComponent(topicId)}.json`,
    8000
  );
  return Array.isArray(data?.questions) ? data.questions : null;
}

// R2 stores questions by topic, not subtopic. Resolve subtopic -> parent topic
// from curriculum.json, then fetch the topic chunk and filter by subtopic_id.
const R2_CURRICULUM_CACHE_TTL_MS = 5 * 60 * 1000;
let r2CurriculumCache: {
  subjects: any[];
  chapters: any[];
  topics: any[];
  subtopics: any[];
  subtopicToTopicMap: Map<string, string>;
  fetchedAt: number;
} | null = null;

async function loadR2CurriculumForMapping(): Promise<{
  subtopicToTopicMap: Map<string, string>;
} | null> {
  if (r2CurriculumCache && Date.now() - r2CurriculumCache.fetchedAt < R2_CURRICULUM_CACHE_TTL_MS) {
    return { subtopicToTopicMap: r2CurriculumCache.subtopicToTopicMap };
  }
  const curriculum = await fetchR2Curriculum();
  if (!curriculum) return null;

  const subtopicToTopicMap = new Map<string, string>();
  for (const st of curriculum.subtopics || []) {
    if (st.id && st.topic_id) {
      subtopicToTopicMap.set(st.id, st.topic_id);
    }
  }

  r2CurriculumCache = {
    ...curriculum,
    subtopicToTopicMap,
    fetchedAt: Date.now(),
  };
  return { subtopicToTopicMap };
}

export async function fetchR2QuestionsBySubTopic(subtopicId: string): Promise<any[] | null> {
  if (!subtopicId) return null;
  
  const mapping = await loadR2CurriculumForMapping();
  if (!mapping) return null;
  
  const topicId = mapping.subtopicToTopicMap.get(subtopicId);
  if (!topicId) return null;
  
  const topicQuestions = await fetchR2TopicQuestions(topicId);
  if (!topicQuestions) return null;
  
  // Filter questions by subtopic_id
  return topicQuestions.filter((q: any) => q.subtopic_id === subtopicId);
}

export function clearR2CurriculumCache(): void {
  r2CurriculumCache = null;
}
