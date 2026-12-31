import { PYQPaper, PYQPaperAttempt } from "../types";
import { safeSetLocalStorageItem } from "./safeStorage";
import { isTestOrMockPYQ } from "./cleanSlate";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { withTimeout, ADMIN_FETCH_TIMEOUT_MS } from "./timeoutRace";
import { sortPYQPapers } from "./pyqSort";

const PYQ_PAPERS_STORAGE_KEY = "remix_rajprep_pyq_papers_v2";
const PYQ_ATTEMPTS_STORAGE_KEY = "remix_rajprep_pyq_attempts_v2";
const DELETED_PYQ_PAPERS_KEY = "remix_rajprep_deleted_pyq_papers_v1";

let inMemoryPYQPapers: PYQPaper[] | null = null;

export const INITIAL_PYQ_PAPERS: PYQPaper[] = [];

export function mapRowToPYQPaper(r: any): PYQPaper {
  return {
    id: r.id,
    title: r.title || "",
    hindiTitle: r.hindi_title || "",
    examBoard: r.exam_board || "RPSC",
    paperYear: r.paper_year || "",
    examDate: r.exam_date || undefined,
    category: r.category || "",
    description: r.description || "",
    hindiDescription: r.hindi_description || undefined,
    durationMinutes: Number(r.duration_minutes) || 180,
    totalMarks: Number(r.total_marks) || 200,
    marksPerQuestion: Number(r.marks_per_question) || 2,
    negativeMarking: Number(r.negative_marking) || 0.33,
    questionCount: Number(r.question_count) || (Array.isArray(r.questions) ? r.questions.length : 0),
    questions: Array.isArray(r.questions) ? r.questions : [],
    pdfUrl: r.pdf_url || undefined,
    officialKeyReleased: Boolean(r.official_key_released),
    isPublished: r.is_published !== false,
    sortOrder: r.sort_order != null && Number(r.sort_order) > 0 ? Number(r.sort_order) : undefined,
    folderId: r.folder_id || undefined,
    attemptStats: r.attempt_stats || undefined,
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at || undefined,
  };
}

export function mapPYQPaperToRow(p: PYQPaper): any {
  return {
    id: p.id,
    title: p.title || "",
    hindi_title: p.hindiTitle || "",
    exam_board: p.examBoard || "RPSC",
    paper_year: p.paperYear || "",
    exam_date: p.examDate || null,
    category: p.category || "",
    description: p.description || "",
    hindi_description: p.hindiDescription || null,
    duration_minutes: p.durationMinutes || 180,
    total_marks: p.totalMarks || 200,
    marks_per_question: p.marksPerQuestion || 2,
    negative_marking: p.negativeMarking ?? 0.33,
    question_count: (p.questions || []).length,
    questions: p.questions || [],
    pdf_url: p.pdfUrl || null,
    official_key_released: Boolean(p.officialKeyReleased),
    is_published: p.isPublished !== false,
    sort_order: p.sortOrder ?? 0,
    folder_id: p.folderId || null,
    attempt_stats: p.attemptStats || null,
    created_at: p.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

export function loadLocalPYQPapers(): PYQPaper[] {
  if (inMemoryPYQPapers && inMemoryPYQPapers.length > 0) {
    return inMemoryPYQPapers.filter((p) => !isTestOrMockPYQ(p));
  }
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(PYQ_PAPERS_STORAGE_KEY) : null;
    if (!raw) {
      inMemoryPYQPapers = INITIAL_PYQ_PAPERS;
      safeSetLocalStorageItem(PYQ_PAPERS_STORAGE_KEY, JSON.stringify(INITIAL_PYQ_PAPERS));
      return INITIAL_PYQ_PAPERS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const cleanPapers = parsed.filter((p) => !isTestOrMockPYQ(p));
      inMemoryPYQPapers = cleanPapers;
      return cleanPapers;
    }
    inMemoryPYQPapers = INITIAL_PYQ_PAPERS;
    return INITIAL_PYQ_PAPERS;
  } catch (e) {
    console.warn("Notice loading local PYQ papers, using defaults:", e);
    return INITIAL_PYQ_PAPERS;
  }
}

const NON_EMPTY_QUESTIONS_RE = /"questions"\s*:\s*\[(?!\s*\])/;
let pyqPersistGeneration = 0;

function buildPYQMetadataOnly(papers: PYQPaper[]): PYQPaper[] {
  return (papers || []).map((p) => ({
    ...p,
    questionCount:
      typeof p.questionCount === "number" && p.questionCount > 0
        ? p.questionCount
        : Array.isArray(p.questions)
          ? p.questions.length
          : 0,
    questions: [],
  }));
}

function readLegacyPYQPapersWithQuestions(): PYQPaper[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(PYQ_PAPERS_STORAGE_KEY);
    if (!raw || !NON_EMPTY_QUESTIONS_RE.test(raw)) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is PYQPaper =>
        Boolean(p && p.id && Array.isArray(p.questions) && p.questions.length > 0)
    );
  } catch {
    return [];
  }
}

export function saveLocalPYQPapers(papers: PYQPaper[]): void {
  inMemoryPYQPapers = papers;
  const gen = ++pyqPersistGeneration;

  // Collect papers that carry full questions[], and also rescue any unmigrated legacy
  // questions still living in localStorage for surviving paper IDs (upgrade safety).
  const toPersistMap = new Map<string, PYQPaper>();
  const survivingIds = new Set<string>();
  for (const p of papers || []) {
    if (!p || !p.id) continue;
    survivingIds.add(p.id);
    if (Array.isArray(p.questions) && p.questions.length > 0) {
      toPersistMap.set(p.id, p);
    }
  }
  for (const legacy of readLegacyPYQPapersWithQuestions()) {
    if (survivingIds.has(legacy.id) && !toPersistMap.has(legacy.id)) {
      toPersistMap.set(legacy.id, legacy);
    }
  }

  const papersToPersist = Array.from(toPersistMap.values());
  if (papersToPersist.length === 0) {
    // Safe to write metadata-only immediately: neither the incoming list nor legacy
    // localStorage contains unpersisted questions for surviving papers.
    safeSetLocalStorageItem(PYQ_PAPERS_STORAGE_KEY, JSON.stringify(buildPYQMetadataOnly(papers)));
    return;
  }

  // Keep existing localStorage intact until IndexedDB commits STORES.PYQS (F15 upgrade safety).
  // Stripping questions[] before IDB resolves creates a crash/kill data-loss window.
  import("./localDatabaseEngine")
    .then(({ saveLocalPYQPapers: saveIdbPYQPapers }) => saveIdbPYQPapers(papersToPersist))
    .then(() => {
      if (gen !== pyqPersistGeneration) return;
      safeSetLocalStorageItem(
        PYQ_PAPERS_STORAGE_KEY,
        JSON.stringify(buildPYQMetadataOnly(inMemoryPYQPapers || papers))
      );
    })
    .catch((err) => {
      console.warn(
        "[PYQStorage] IndexedDB PYQ persist failed; keeping localStorage copy intact:",
        err
      );
    });
}

export function loadLocalPYQAttempts(): PYQPaperAttempt[] {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(PYQ_ATTEMPTS_STORAGE_KEY) : null;
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.warn("Notice loading PYQ attempts:", e);
    return [];
  }
}

export function saveLocalPYQAttempts(attempts: PYQPaperAttempt[]): void {
  safeSetLocalStorageItem(PYQ_ATTEMPTS_STORAGE_KEY, JSON.stringify(attempts));
}

export async function recordPYQAttempt(attempt: PYQPaperAttempt): Promise<void> {
  try {
    const attempts = loadLocalPYQAttempts();
    const existingIdx = attempts.findIndex((a) => a.attemptId === attempt.attemptId);

    if (existingIdx >= 0) {
      attempts[existingIdx] = attempt;
    } else {
      attempts.unshift(attempt);
    }
    saveLocalPYQAttempts(attempts);
  } catch (e) {
    console.warn("Notice recording PYQ attempt:", e);
  }
}

export function getDeletedPYQIds(): string[] {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(DELETED_PYQ_PAPERS_KEY) : null;
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addDeletedPYQId(id: string): void {
  try {
    const ids = getDeletedPYQIds();
    if (!ids.includes(id)) {
      ids.push(id);
      safeSetLocalStorageItem(DELETED_PYQ_PAPERS_KEY, JSON.stringify(ids));
    }
  } catch {}
}

/** Clears the local tombstones after a full cloud sync/restore. */
export function clearDeletedPYQIds(): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(DELETED_PYQ_PAPERS_KEY);
    }
  } catch {}
}

export async function savePYQPaper(
  paper: Partial<PYQPaper> & { id: string },
  options?: { strictCloud?: boolean }
): Promise<PYQPaper[]> {
  const current = loadLocalPYQPapers();
  const idx = current.findIndex((p) => p.id === paper.id);

  const updatedPaper: PYQPaper = {
    ...current[idx],
    ...paper,
    updatedAt: new Date().toISOString(),
    createdAt: idx >= 0 && current[idx]?.createdAt ? current[idx].createdAt : (paper.createdAt || new Date().toISOString()),
  };

  let updatedList: PYQPaper[];
  if (idx >= 0) {
    updatedList = [...current];
    updatedList[idx] = updatedPaper;
  } else {
    updatedList = [updatedPaper, ...current];
  }

  saveLocalPYQPapers(updatedList);

  if (isSupabaseConfigured()) {
    try {
      const row = mapPYQPaperToRow(updatedPaper);
      const { error } = await supabase.from("pyq_papers").upsert(row);
      if (error) {
        if (options?.strictCloud) {
          throw new Error(error.message || "Failed to save PYQ paper to database.");
        }
        const msg = (error.message || "").toLowerCase();
        if (msg.includes("sort_order") || msg.includes("folder_id")) {
          const { sort_order: _s, folder_id: _f, ...rowFallback } = row;
          const retry = await supabase.from("pyq_papers").upsert(rowFallback);
          if (retry.error) {
            console.warn("[PYQStorage] Cloud upsert warning:", retry.error.message);
          } else {
            import("./r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
          }
        } else {
          console.warn("[PYQStorage] Cloud upsert warning:", error.message);
        }
      } else {
        import("./r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
      }
    } catch (cloudErr) {
      if (options?.strictCloud) throw cloudErr;
      console.warn("[PYQStorage] Cloud save exception:", cloudErr);
    }
  }

  return updatedList;
}

export async function deletePYQPaper(paperId: string): Promise<PYQPaper[]> {
  const current = loadLocalPYQPapers();
  const updatedList = current.filter((p) => p.id !== paperId);
  saveLocalPYQPapers(updatedList);
  addDeletedPYQId(paperId);

  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from("pyq_papers").delete().eq("id", paperId);
      if (error) {
        console.warn("[PYQStorage] Cloud delete warning:", error.message);
      } else {
        import("./r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
      }
    } catch (cloudErr) {
      console.warn("[PYQStorage] Cloud delete exception:", cloudErr);
    }
  }

  return updatedList;
}

const PYQ_METADATA_COLUMNS =
  "id,title,hindi_title,exam_board,paper_year,exam_date,category,description,hindi_description,duration_minutes,total_marks,marks_per_question,negative_marking,question_count,pdf_url,official_key_released,is_published,attempt_stats,created_at,updated_at,folder_id,sort_order";
const PYQ_FETCH_TTL_MS = 10 * 60 * 1000;
const PYQ_LAST_FETCH_KEY = "disha_pyq_last_fetch_ts";
let inFlightPYQFetch: Promise<PYQPaper[]> | null = null;
let lastPYQFetchTs = 0;

export async function fetchPYQPapers(options?: { force?: boolean }): Promise<PYQPaper[]> {
  const localList = loadLocalPYQPapers();
  const deletedIds = new Set(getDeletedPYQIds());

  if (!isSupabaseConfigured()) {
    return sortPYQPapers(localList.filter((p) => !deletedIds.has(p.id)));
  }

  const now = Date.now();
  if (!options?.force && localList.length > 0) {
    let ts = lastPYQFetchTs;
    if (!ts && typeof localStorage !== "undefined") {
      try {
        ts = Number(localStorage.getItem(PYQ_LAST_FETCH_KEY) || 0);
        if (Number.isFinite(ts) && ts > 0) lastPYQFetchTs = ts;
      } catch {}
    }
    if (ts > 0 && now - ts < PYQ_FETCH_TTL_MS) {
      return sortPYQPapers(localList.filter((p) => !deletedIds.has(p.id)));
    }
  }

  if (inFlightPYQFetch) {
    return inFlightPYQFetch;
  }

  inFlightPYQFetch = (async () => {
    // Try zero-egress Cloudflare R2 index first on non-forced loads
    if (!options?.force) {
      try {
        const { fetchR2PyqIndex } = await import("./r2CurriculumLoader");
        const r2Index = await fetchR2PyqIndex();
        if (r2Index && Array.isArray(r2Index.papers) && r2Index.papers.length > 0) {
          const cloudPapers = r2Index.papers.map(mapRowToPYQPaper).filter((p) => !deletedIds.has(p.id));
          const mergedMap = new Map<string, PYQPaper>();
          for (const lp of localList) {
            if (!deletedIds.has(lp.id)) mergedMap.set(lp.id, lp);
          }
          for (const cp of cloudPapers) {
            const prev = mergedMap.get(cp.id);
            const preservedQuestions =
              cp.questions.length > 0
                ? cp.questions
                : prev && Array.isArray(prev.questions) && prev.questions.length > 0
                  ? prev.questions
                  : [];
            mergedMap.set(cp.id, { ...cp, questions: preservedQuestions });
          }
          const mergedList = sortPYQPapers(Array.from(mergedMap.values()));
          saveLocalPYQPapers(mergedList);
          lastPYQFetchTs = Date.now();
          try {
            if (typeof localStorage !== "undefined") {
              localStorage.setItem(PYQ_LAST_FETCH_KEY, String(lastPYQFetchTs));
            }
          } catch {}
          return mergedList;
        }
      } catch {}
    }

    try {
      const result: any = await withTimeout(
        supabase
          .from("pyq_papers")
          .select(PYQ_METADATA_COLUMNS)
          .order("paper_year", { ascending: false }),
        ADMIN_FETCH_TIMEOUT_MS
      );
      const { data, error } = result ?? { data: null, error: null };

      if (!error && Array.isArray(data)) {
        const cloudPapers = data.map(mapRowToPYQPaper).filter((p) => !deletedIds.has(p.id));
        const mergedMap = new Map<string, PYQPaper>();
        for (const lp of localList) {
          if (!deletedIds.has(lp.id)) mergedMap.set(lp.id, lp);
        }
        for (const cp of cloudPapers) {
          const prev = mergedMap.get(cp.id);
          // Preserve lazily-fetched questions when refreshing metadata-only rows
          const preservedQuestions =
            cp.questions.length > 0
              ? cp.questions
              : prev && Array.isArray(prev.questions) && prev.questions.length > 0
                ? prev.questions
                : [];
          mergedMap.set(cp.id, { ...cp, questions: preservedQuestions });
        }
        const mergedList = sortPYQPapers(Array.from(mergedMap.values()));
        saveLocalPYQPapers(mergedList);
        lastPYQFetchTs = Date.now();
        try {
          if (typeof localStorage !== "undefined") {
            localStorage.setItem(PYQ_LAST_FETCH_KEY, String(lastPYQFetchTs));
          }
        } catch {}
        return mergedList;
      }
    } catch (err) {
      console.warn("[PYQStorage] Error fetching PYQ papers from cloud:", err);
    }

    return sortPYQPapers(localList.filter((p) => !deletedIds.has(p.id)));
  })().finally(() => {
    inFlightPYQFetch = null;
  });

  return inFlightPYQFetch;
}

export function subscribeToPublishedPYQPapers(
  callback: (papers: PYQPaper[]) => void
): () => void {
  const deletedIds = new Set(getDeletedPYQIds());
  const initial = sortPYQPapers(
    loadLocalPYQPapers().filter((p) => !deletedIds.has(p.id) && p.isPublished !== false)
  );
  callback(initial);

  // Fetch fresh from cloud asynchronously
  fetchPYQPapers()
    .then((fresh) => {
      const published = sortPYQPapers(fresh.filter((p) => p.isPublished !== false));
      callback(published);
    })
    .catch(() => {});

  // Zero-Realtime design (50k MAU): PYQ metadata loads from R2 pyq_index.json + 10m TTL cache
  // instead of holding a persistent WebSocket slot against Supabase Free's 200-conn cap.
  return () => {};
}

export async function fetchMCQsByPYQPaper(paperId: string): Promise<any[]> {
  const localPapers = loadLocalPYQPapers();
  const found = localPapers.find((p) => p.id === paperId);
  if (found && Array.isArray(found.questions) && found.questions.length > 0) {
    return found.questions;
  }

  // Canonical IndexedDB STORES.PYQS lookup (O(1) by paperId) for instant offline access (F15)
  try {
    const { getLocalPYQPaperById } = await import("./localDatabaseEngine");
    const idbPaper = await getLocalPYQPaperById(paperId);
    if (idbPaper && Array.isArray(idbPaper.questions) && idbPaper.questions.length > 0) {
      if (inMemoryPYQPapers) {
        inMemoryPYQPapers = inMemoryPYQPapers.map((p) =>
          p.id === paperId ? { ...p, questions: idbPaper.questions } : p
        );
      }
      return idbPaper.questions;
    }
  } catch {}

  const cacheFetchedQuestions = (questions: any[]) => {
    if (!Array.isArray(questions) || questions.length === 0) return;
    if (found) {
      const updatedPaper: PYQPaper = {
        ...found,
        questionCount: Math.max(found.questionCount || 0, questions.length),
        questions,
      };
      if (inMemoryPYQPapers) {
        inMemoryPYQPapers = inMemoryPYQPapers.map((p) =>
          p.id === paperId ? updatedPaper : p
        );
      }
      import("./localDatabaseEngine")
        .then(({ upsertLocalPYQPaper }) => upsertLocalPYQPaper(updatedPaper))
        .catch(() => {});
    }
  };

  // Try zero-egress Cloudflare R2 per-paper JSON first
  try {
    const { fetchR2PyqPaperQuestions } = await import("./r2CurriculumLoader");
    const r2Questions = await fetchR2PyqPaperQuestions(paperId);
    if (Array.isArray(r2Questions) && r2Questions.length > 0) {
      cacheFetchedQuestions(r2Questions);
      return r2Questions;
    }
  } catch {}

  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from("pyq_papers")
        .select("questions")
        .eq("id", paperId)
        .single();

      if (!error && data && Array.isArray(data.questions)) {
        cacheFetchedQuestions(data.questions);
        return data.questions;
      }
    } catch (err) {
      console.warn("[PYQStorage] Error fetching MCQs for paper:", err);
    }
  }

  return [];
}
