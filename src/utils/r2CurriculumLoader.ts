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
