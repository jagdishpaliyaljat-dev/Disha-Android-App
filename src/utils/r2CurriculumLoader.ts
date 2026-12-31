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
  /** Exact question count per topic id (present in manifests exported after 2026-12-12). */
  topicCounts?: Record<string, number>;
  /** Published news articles mirrored into news.json (present in manifests after 2026-12-12). */
  newsCount?: number;
  newsHash?: string;
  configHash?: string;
  pyqCount?: number;
  pyqIndexHash?: string;
}

const DEFAULT_R2_CDN_URL = 'https://cdn.dishapyq.online';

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

async function fetchCdnJson<T>(path: string, timeoutMs = 8000, init?: RequestInit): Promise<T | null> {
  if (!isR2CurriculumEnabled()) return null;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(buildCdnUrl(path), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      ...init,
      signal: controller ? controller.signal : init?.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

export async function fetchR2Manifest(): Promise<R2Manifest | null> {
  return fetchCdnJson<R2Manifest>('manifest.json', 6000, { cache: 'no-cache' });
}

export async function fetchR2Curriculum(versionHash?: string): Promise<{
  subjects: any[];
  chapters: any[];
  topics: any[];
  subtopics: any[];
} | null> {
  const path = versionHash ? `curriculum.json?v=${encodeURIComponent(versionHash)}` : 'curriculum.json';
  return fetchCdnJson(path, 8000);
}

export interface R2CurriculumRows {
  subjects: any[];
  chapters: any[];
  topics: any[];
  subtopics: any[];
}

/**
 * Resolves exact question counts at Subject/Chapter/Topic/SubTopic level from
 * curriculum row `question_count` fields and/or manifest `topicCounts`, so the
 * student UI can show correct counts on first paint without loading questions.
 * Rows keep their original fields; `questionCount` is added when resolved
 * (absent only when neither the row nor the manifest carries any count data).
 */
export function resolveR2CurriculumCounts(
  curriculum: R2CurriculumRows,
  manifest?: Pick<R2Manifest, "topicCounts"> | null
): R2CurriculumRows {
  const rowCount = (row: any): number | undefined =>
    typeof row?.question_count === "number"
      ? row.question_count
      : typeof row?.questionCount === "number"
      ? row.questionCount
      : undefined;

  const manifestCounts = manifest?.topicCounts || {};
  const topics = (curriculum.topics || []).map((t: any) => {
    const resolved =
      rowCount(t) ?? (typeof manifestCounts[t.id] === "number" ? manifestCounts[t.id] : undefined);
    return resolved === undefined ? t : { ...t, questionCount: resolved };
  });

  const chapterSums = new Map<string, number>();
  const subjectSums = new Map<string, number>();
  const chapterToSubject = new Map<string, string>();
  for (const c of curriculum.chapters || []) {
    if (c?.id && c?.subject_id) chapterToSubject.set(c.id, c.subject_id);
  }
  for (const t of topics) {
    if (typeof t.questionCount !== "number") continue;
    if (t.chapter_id) chapterSums.set(t.chapter_id, (chapterSums.get(t.chapter_id) || 0) + t.questionCount);
    const sid = t.subject_id || (t.chapter_id ? chapterToSubject.get(t.chapter_id) : undefined);
    if (sid) subjectSums.set(sid, (subjectSums.get(sid) || 0) + t.questionCount);
  }

  const chapters = (curriculum.chapters || []).map((c: any) => {
    const resolved = rowCount(c) ?? (chapterSums.has(c.id) ? chapterSums.get(c.id) : undefined);
    return resolved === undefined ? c : { ...c, questionCount: resolved };
  });
  const subjects = (curriculum.subjects || []).map((s: any) => {
    const resolved = rowCount(s) ?? (subjectSums.has(s.id) ? subjectSums.get(s.id) : undefined);
    return resolved === undefined ? s : { ...s, questionCount: resolved };
  });
  const subtopics = (curriculum.subtopics || []).map((st: any) => {
    const resolved = rowCount(st);
    return resolved === undefined ? st : { ...st, questionCount: resolved };
  });

  return { subjects, chapters, topics, subtopics };
}

// Short-lived manifest cache used for topic-hash cache-busting. The hash in
// manifest.topicHashes changes whenever a topic chunk is re-published, so
// appending ?v=<hash> guarantees students never serve a stale SWR chunk.
let manifestCache: { fetchedAt: number; data: R2Manifest | null } | null = null;
let inFlightManifest: Promise<R2Manifest | null> | null = null;
const MANIFEST_CACHE_TTL_MS = 20 * 1000;

function refreshManifestInBackground(): Promise<R2Manifest | null> {
  if (inFlightManifest) return inFlightManifest;
  inFlightManifest = fetchR2Manifest()
    .then((data) => {
      // Never negative-cache null manifests so a transient blip does not disable ?v=<hash> cache-busting
      if (data) {
        const prevConfigHash = manifestCache?.data?.configHash;
        const prevPyqHash = manifestCache?.data?.pyqIndexHash;
        if (prevConfigHash && data.configHash && prevConfigHash !== data.configHash) {
          r2ConfigCache = null;
        }
        if (prevPyqHash && data.pyqIndexHash && prevPyqHash !== data.pyqIndexHash) {
          r2PyqIndexCache = null;
        }
        manifestCache = { fetchedAt: Date.now(), data };
      }
      return data;
    })
    .finally(() => {
      inFlightManifest = null;
    });
  return inFlightManifest;
}

export async function fetchR2ManifestCached(): Promise<R2Manifest | null> {
  if (manifestCache?.data) {
    if (Date.now() - manifestCache.fetchedAt >= MANIFEST_CACHE_TTL_MS) {
      // Stale-while-revalidate (F17): return cached manifest immediately and refresh once in background
      void refreshManifestInBackground().catch(() => {});
    }
    return manifestCache.data;
  }
  return refreshManifestInBackground();
}

export async function fetchR2TopicQuestions(topicId: string): Promise<any[] | null> {
  if (!topicId) return null;
  let path = `topics/${encodeURIComponent(topicId)}.json`;
  try {
    const manifest = await fetchR2ManifestCached();
    const hash = manifest?.topicHashes?.[topicId];
    if (hash) path += `?v=${encodeURIComponent(hash)}`;
  } catch {}
  const data = await fetchCdnJson<{ questions?: any[] }>(
    path,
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
  curriculumHash?: string;
  fetchedAt: number;
} | null = null;

async function loadR2CurriculumForMapping(): Promise<{
  subtopicToTopicMap: Map<string, string>;
} | null> {
  const manifest = await fetchR2ManifestCached().catch(() => null);
  const hashChanged = Boolean(
    manifest?.curriculumHash &&
    r2CurriculumCache?.curriculumHash &&
    manifest.curriculumHash !== r2CurriculumCache.curriculumHash
  );
  if (
    r2CurriculumCache &&
    !hashChanged &&
    Date.now() - r2CurriculumCache.fetchedAt < R2_CURRICULUM_CACHE_TTL_MS
  ) {
    return { subtopicToTopicMap: r2CurriculumCache.subtopicToTopicMap };
  }
  const curriculum = await fetchR2Curriculum(manifest?.curriculumHash);
  if (!curriculum) return r2CurriculumCache ? { subtopicToTopicMap: r2CurriculumCache.subtopicToTopicMap } : null;

  const subtopicToTopicMap = new Map<string, string>();
  for (const st of curriculum.subtopics || []) {
    if (st.id && st.topic_id) {
      subtopicToTopicMap.set(st.id, st.topic_id);
    }
  }

  r2CurriculumCache = {
    ...curriculum,
    subtopicToTopicMap,
    curriculumHash: manifest?.curriculumHash,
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

export async function fetchR2News(): Promise<{ generatedAt?: string; count?: number; articles: any[] } | null> {
  let path = "news.json";
  try {
    const manifest = await fetchR2ManifestCached();
    if (manifest?.newsHash) path += `?v=${encodeURIComponent(manifest.newsHash)}`;
  } catch {}
  const data = await fetchCdnJson<{ generatedAt?: string; count?: number; articles?: any[] }>(path, 8000);
  if (!data || !Array.isArray(data.articles)) return null;
  return { generatedAt: data.generatedAt, count: data.count, articles: data.articles };
}

export interface R2ConfigBundle {
  generatedAt?: string;
  appSettings?: Record<string, { value: any; updated_at?: string | null; updated_by?: string | null }>;
  subscriptionPlans?: any[];
  featureAccess?: any[];
  banners?: any[];
  broadcastNotifications?: any[];
  liveTestsMeta?: any[];
}

export interface R2PyqIndex {
  generatedAt?: string;
  count?: number;
  papers: any[];
}

const R2_CONFIG_CACHE_TTL_MS = 2 * 60 * 1000;
let r2ConfigCache: { fetchedAt: number; configHash?: string; data: R2ConfigBundle } | null = null;
let inFlightR2Config: Promise<R2ConfigBundle | null> | null = null;

function refreshR2ConfigInBackground(): Promise<R2ConfigBundle | null> {
  if (inFlightR2Config) return inFlightR2Config;
  inFlightR2Config = (async () => {
    let path = 'config.json';
    let manifestHash: string | undefined;
    try {
      const manifest = await fetchR2ManifestCached();
      if (manifest?.configHash) {
        manifestHash = manifest.configHash;
        path += `?v=${encodeURIComponent(manifest.configHash)}`;
      }
    } catch {}
    const data = await fetchCdnJson<R2ConfigBundle>(path, 6000);
    if (data && typeof data === 'object') {
      r2ConfigCache = { fetchedAt: Date.now(), configHash: manifestHash, data };
      return data;
    }
    return null;
  })().finally(() => {
    inFlightR2Config = null;
  });
  return inFlightR2Config;
}

export async function fetchR2ConfigBundle(options?: { force?: boolean }): Promise<R2ConfigBundle | null> {
  if (!isR2CurriculumEnabled()) return null;
  if (!options?.force && r2ConfigCache) {
    const manifestHash = manifestCache?.data?.configHash;
    const hashMismatch = Boolean(manifestHash && r2ConfigCache.configHash && manifestHash !== r2ConfigCache.configHash);
    if (hashMismatch) {
      return refreshR2ConfigInBackground();
    }
    if (Date.now() - r2ConfigCache.fetchedAt >= R2_CONFIG_CACHE_TTL_MS) {
      // Stale-while-revalidate: return cached config immediately and refresh once in background
      void refreshR2ConfigInBackground().catch(() => {});
    }
    return r2ConfigCache.data;
  }
  return refreshR2ConfigInBackground();
}

let r2PyqIndexCache: { fetchedAt: number; pyqIndexHash?: string; data: R2PyqIndex } | null = null;
let inFlightR2PyqIndex: Promise<R2PyqIndex | null> | null = null;

function refreshR2PyqIndexInBackground(): Promise<R2PyqIndex | null> {
  if (inFlightR2PyqIndex) return inFlightR2PyqIndex;
  inFlightR2PyqIndex = (async () => {
    let path = 'pyq_index.json';
    let manifestHash: string | undefined;
    try {
      const manifest = await fetchR2ManifestCached();
      if (manifest?.pyqIndexHash) {
        manifestHash = manifest.pyqIndexHash;
        path += `?v=${encodeURIComponent(manifest.pyqIndexHash)}`;
      }
    } catch {}
    const data = await fetchCdnJson<R2PyqIndex>(path, 6000);
    if (data && Array.isArray(data.papers)) {
      r2PyqIndexCache = { fetchedAt: Date.now(), pyqIndexHash: manifestHash, data };
      return data;
    }
    return null;
  })().finally(() => {
    inFlightR2PyqIndex = null;
  });
  return inFlightR2PyqIndex;
}

export async function fetchR2PyqIndex(options?: { force?: boolean }): Promise<R2PyqIndex | null> {
  if (!isR2CurriculumEnabled()) return null;
  if (!options?.force && r2PyqIndexCache) {
    const manifestHash = manifestCache?.data?.pyqIndexHash;
    const hashMismatch = Boolean(manifestHash && r2PyqIndexCache.pyqIndexHash && manifestHash !== r2PyqIndexCache.pyqIndexHash);
    if (hashMismatch) {
      return refreshR2PyqIndexInBackground();
    }
    if (Date.now() - r2PyqIndexCache.fetchedAt >= R2_CONFIG_CACHE_TTL_MS) {
      // Stale-while-revalidate: return cached index immediately and refresh once in background
      void refreshR2PyqIndexInBackground().catch(() => {});
    }
    return r2PyqIndexCache.data;
  }
  return refreshR2PyqIndexInBackground();
}

export async function fetchR2PyqPaperQuestions(paperId: string, versionHash?: string): Promise<any[] | null> {
  if (!paperId || !isR2CurriculumEnabled()) return null;
  let path = `pyq/${encodeURIComponent(paperId)}.json`;
  if (versionHash) {
    path += `?v=${encodeURIComponent(versionHash)}`;
  } else {
    try {
      const index = await fetchR2PyqIndex();
      const entry = index?.papers?.find((p: any) => p?.id === paperId);
      if (entry?.r2Hash) path += `?v=${encodeURIComponent(entry.r2Hash)}`;
    } catch {}
  }
  const data = await fetchCdnJson<{ questions?: any[] }>(path, 8000);
  return Array.isArray(data?.questions) ? data.questions : null;
}

export function clearR2CurriculumCache(): void {
  r2CurriculumCache = null;
  manifestCache = null;
  r2ConfigCache = null;
  r2PyqIndexCache = null;
}
