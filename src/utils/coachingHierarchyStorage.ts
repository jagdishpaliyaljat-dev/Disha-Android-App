import { Coaching, CoachingExam, CoachingTestSeries } from "../types";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { isUserAdmin, loadUserProfile } from "./userProfileStorage";

const LOCAL_KEY_COACHING = "disha2020_coaching_list";
const LEGACY_LOCAL_KEY_COACHING = "quizpro_coaching_list";
const LOCAL_KEY_EXAMS = "disha2020_coaching_exams";
const LEGACY_LOCAL_KEY_EXAMS = "quizpro_coaching_exams";
const LOCAL_KEY_SERIES = "disha2020_coaching_series";
const LEGACY_LOCAL_KEY_SERIES = "quizpro_coaching_series";

const DEFAULT_COACHINGS: Coaching[] = [];
const DEFAULT_EXAMS: CoachingExam[] = [];
const DEFAULT_SERIES: CoachingTestSeries[] = [];

const DEMO_IDS = new Set([
  "coaching_utkarsh",
  "coaching_springboard",
  "coaching_subhash_charan",
  "exam_ras_pre",
  "exam_rsmssb_cet",
  "exam_ras_mains_gk",
  "exam_rajasthan_gk_special",
  "series_ras_pre_2026",
  "series_cet_level_1",
  "series_springboard_ras_mains",
  "series_subhash_gk_3000",
]);

function loadLocalData<T extends { id?: string }>(key: string, defaultData: T[]): T[] {
  if (typeof localStorage === "undefined") return defaultData;
  try {
    const legacyKey = key.replace("disha2020_", "quizpro_");
    const raw = localStorage.getItem(key) || localStorage.getItem(legacyKey);
    if (!raw) {
      return defaultData;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaultData;
    
    const cleaned = parsed.filter((item) => !item.id || !DEMO_IDS.has(item.id));
    if (cleaned.length !== parsed.length) {
      localStorage.setItem(key, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return defaultData;
  }
}

function saveLocalData<T>(key: string, data: T[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.error(`Failed to save to local storage: ${key}`, e);
  }
}

// ── Row mappers (snake_case cloud ↔ camelCase app) ──────────────────────────

function mapCoachingRow(r: any): Coaching {
  return {
    id: r.id,
    name: r.name || "",
    logoUrl: r.logo_url || undefined,
    description: r.description || undefined,
    isActive: r.is_active !== false,
    order: Number(r.display_order ?? r.order) || 0,
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at || r.created_at || new Date().toISOString(),
  };
}

function coachingToRow(c: Coaching): any {
  return {
    id: c.id,
    name: c.name,
    logo_url: c.logoUrl || null,
    description: c.description || null,
    is_active: c.isActive !== false,
    display_order: Number(c.order) || 0,
    created_at: c.createdAt,
    updated_at: c.updatedAt,
  };
}

function mapExamRow(r: any): CoachingExam {
  return {
    id: r.id,
    coachingId: r.coaching_id || "",
    examName: r.exam_name || "",
    description: r.description || undefined,
    badge: r.badge || undefined,
    directTestIds: Array.isArray(r.direct_test_ids) ? r.direct_test_ids : [],
    isActive: r.is_active !== false,
    order: Number(r.display_order ?? r.order) || 0,
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at || r.created_at || new Date().toISOString(),
  };
}

function examToRow(e: CoachingExam): any {
  return {
    id: e.id,
    coaching_id: e.coachingId,
    exam_name: e.examName,
    description: e.description || null,
    badge: e.badge || null,
    direct_test_ids: e.directTestIds || [],
    is_active: e.isActive !== false,
    display_order: Number(e.order) || 0,
    created_at: e.createdAt,
    updated_at: e.updatedAt,
  };
}

function mapSeriesRow(r: any): CoachingTestSeries {
  return {
    id: r.id,
    coachingId: r.coaching_id || "",
    examId: r.exam_id || "",
    seriesName: r.series_name || "",
    description: r.description || undefined,
    badge: r.badge || undefined,
    testIds: Array.isArray(r.test_ids) ? r.test_ids : [],
    isActive: r.is_active !== false,
    order: Number(r.display_order ?? r.order) || 0,
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at || r.created_at || new Date().toISOString(),
  };
}

function seriesToRow(s: CoachingTestSeries): any {
  return {
    id: s.id,
    coaching_id: s.coachingId,
    exam_id: s.examId,
    series_name: s.seriesName,
    description: s.description || null,
    badge: s.badge || null,
    test_ids: s.testIds || [],
    is_active: s.isActive !== false,
    display_order: Number(s.order) || 0,
    created_at: s.createdAt,
    updated_at: s.updatedAt,
  };
}

let cloudWarned = false;
let examSchemaWarned = false;
function warnCloudOnce(context: string, error: any) {
  if (cloudWarned) return;
  cloudWarned = true;
  console.warn(
    `[CoachingHierarchy] Cloud ${context} unavailable (staying local):`,
    error?.message || error,
    "— apply migration 20261215_coaching_hierarchy_cloud.sql"
  );
}

async function cloudUpsert(table: string, row: any): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    let { error } = await supabase.from(table).upsert(row);
    // Pre-migration databases lack badge / direct_test_ids on coaching_exams:
    // retry without those optional columns instead of dropping the whole save.
    if (
      table === "coaching_exams" &&
      error &&
      /badge|direct_test_ids/i.test(error.message || "")
    ) {
      const { badge: _b, direct_test_ids: _d, ...legacyRow } = row;
      const retryRes = await supabase.from(table).upsert(legacyRow);
      error = retryRes.error;
      if (!error && !examSchemaWarned) {
        examSchemaWarned = true;
        console.warn(
          "[CoachingHierarchy] Saved coaching_exams without badge/direct_test_ids (apply migration 20261225_premium_test_series_optional_group.sql)."
        );
      }
    }
    if (error) warnCloudOnce(`upsert ${table}`, error);
  } catch (e) {
    warnCloudOnce(`upsert ${table}`, e);
  }
}

async function cloudDelete(table: string, column: string, value: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const { error } = await supabase.from(table).delete().eq(column, value);
    if (error) warnCloudOnce(`delete ${table}`, error);
  } catch (e) {
    warnCloudOnce(`delete ${table}`, e);
  }
}

/**
 * Pushes any local-only hierarchy rows to the cloud. Runs automatically on
 * fetch for admins (pre-existing localStorage data migrates once the tables
 * exist) and can be called explicitly from the admin panel.
 */
export async function migrateLocalCoachingHierarchyToCloud(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const localCoachings = loadLocalData<Coaching>(LOCAL_KEY_COACHING, DEFAULT_COACHINGS);
  const localExams = loadLocalData<CoachingExam>(LOCAL_KEY_EXAMS, DEFAULT_EXAMS);
  const localSeries = loadLocalData<CoachingTestSeries>(LOCAL_KEY_SERIES, DEFAULT_SERIES);
  for (const c of localCoachings) await cloudUpsert("coachings", coachingToRow(c));
  for (const e of localExams) await cloudUpsert("coaching_exams", examToRow(e));
  for (const s of localSeries) await cloudUpsert("coaching_test_series", seriesToRow(s));
}

async function fetchFromCloud<T extends { id: string }>(
  table: string,
  mapRow: (r: any) => T,
  local: T[],
  toRow: (item: T) => any
): Promise<T[] | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) {
      warnCloudOnce(`fetch ${table}`, error);
      return null;
    }
    const serverRows = (Array.isArray(data) ? data : []).map(mapRow).filter((r) => !DEMO_IDS.has(r.id));
    // Admin devices: migrate local-only rows up so no data is stranded.
    // Student devices: server wins (a coaching deleted by admin stays deleted).
    let merged = serverRows;
    if (isUserAdmin(loadUserProfile())) {
      const serverIds = new Set(serverRows.map((r) => r.id));
      const localOnly = local.filter((item) => item.id && !serverIds.has(item.id));
      for (const item of localOnly) {
        await cloudUpsert(table, toRow(item));
      }
      if (localOnly.length > 0) merged = [...serverRows, ...localOnly];
    }
    return merged;
  } catch (e) {
    warnCloudOnce(`fetch ${table}`, e);
    return null;
  }
}

// ── Coachings ────────────────────────────────────────────────────────────────

export async function fetchCoachings(): Promise<Coaching[]> {
  const local = loadLocalData<Coaching>(LOCAL_KEY_COACHING, DEFAULT_COACHINGS);
  const cloud = await fetchFromCloud("coachings", mapCoachingRow, local, coachingToRow);
  const result = cloud ?? local;
  saveLocalData(LOCAL_KEY_COACHING, result);
  return result;
}

let channelCounter = 0;
function subscribeHierarchy(
  table: string,
  refetch: () => Promise<void>,
  onLocal: () => void
): () => void {
  onLocal();
  refetch();
  if (!isSupabaseConfigured()) return () => {};
  let channel: any = null;
  try {
    channelCounter += 1;
    channel = supabase
      .channel(`coaching-hierarchy-${table}-${channelCounter}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => {
          refetch();
        }
      )
      .subscribe();
  } catch {
    return () => {};
  }
  return () => {
    if (channel) {
      try {
        supabase.removeChannel(channel);
      } catch {}
    }
  };
}

export function subscribeToCoachings(callback: (coachings: Coaching[]) => void): () => void {
  return subscribeHierarchy(
    "coachings",
    async () => callback(await fetchCoachings()),
    () => callback(loadLocalData<Coaching>(LOCAL_KEY_COACHING, DEFAULT_COACHINGS))
  );
}

export async function addCoaching(item: Omit<Coaching, "id" | "createdAt" | "updatedAt">): Promise<Coaching> {
  const current = loadLocalData<Coaching>(LOCAL_KEY_COACHING, DEFAULT_COACHINGS);
  const now = new Date().toISOString();
  const id = `coaching_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const newCoaching: Coaching = {
    ...item,
    id,
    createdAt: now,
    updatedAt: now,
  };

  current.push(newCoaching);
  saveLocalData(LOCAL_KEY_COACHING, current);
  await cloudUpsert("coachings", coachingToRow(newCoaching));
  return newCoaching;
}

export async function updateCoaching(id: string, updates: Partial<Coaching>): Promise<void> {
  const current = loadLocalData<Coaching>(LOCAL_KEY_COACHING, DEFAULT_COACHINGS);
  const index = current.findIndex((c) => c.id === id);
  if (index === -1) return;

  const now = new Date().toISOString();
  current[index] = { ...current[index], ...updates, updatedAt: now };
  saveLocalData(LOCAL_KEY_COACHING, current);
  await cloudUpsert("coachings", coachingToRow(current[index]));
}

export async function deleteCoaching(id: string): Promise<{ success: boolean; message: string }> {
  const current = loadLocalData<Coaching>(LOCAL_KEY_COACHING, DEFAULT_COACHINGS);
  const updated = current.filter((c) => c.id !== id);
  saveLocalData(LOCAL_KEY_COACHING, updated);

  const exams = loadLocalData<CoachingExam>(LOCAL_KEY_EXAMS, DEFAULT_EXAMS);
  const filteredExams = exams.filter((e) => e.coachingId !== id);
  saveLocalData(LOCAL_KEY_EXAMS, filteredExams);

  const series = loadLocalData<CoachingTestSeries>(LOCAL_KEY_SERIES, DEFAULT_SERIES);
  const filteredSeries = series.filter((s) => s.coachingId !== id);
  saveLocalData(LOCAL_KEY_SERIES, filteredSeries);

  await cloudDelete("coaching_test_series", "coaching_id", id);
  await cloudDelete("coaching_exams", "coaching_id", id);
  await cloudDelete("coachings", "id", id);

  return { success: true, message: "Exam deleted successfully" };
}

// ── Exams ────────────────────────────────────────────────────────────────────

export async function fetchCoachingExams(coachingId?: string): Promise<CoachingExam[]> {
  const local = loadLocalData<CoachingExam>(LOCAL_KEY_EXAMS, DEFAULT_EXAMS);
  const cloud = await fetchFromCloud("coaching_exams", mapExamRow, local, examToRow);
  const result = cloud ?? local;
  saveLocalData(LOCAL_KEY_EXAMS, result);
  return coachingId ? result.filter((e) => e.coachingId === coachingId) : result;
}

export function subscribeToCoachingExams(
  coachingId: string | undefined,
  callback: (exams: CoachingExam[]) => void
): () => void {
  return subscribeHierarchy(
    "coaching_exams",
    async () => callback(await fetchCoachingExams(coachingId)),
    () => {
      const all = loadLocalData<CoachingExam>(LOCAL_KEY_EXAMS, DEFAULT_EXAMS);
      callback(coachingId ? all.filter((e) => e.coachingId === coachingId) : all);
    }
  );
}

export async function addCoachingExam(item: Omit<CoachingExam, "id" | "createdAt" | "updatedAt">): Promise<CoachingExam> {
  const current = loadLocalData<CoachingExam>(LOCAL_KEY_EXAMS, DEFAULT_EXAMS);
  const now = new Date().toISOString();
  const id = `exam_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const newExam: CoachingExam = {
    ...item,
    id,
    createdAt: now,
    updatedAt: now,
  };

  current.push(newExam);
  saveLocalData(LOCAL_KEY_EXAMS, current);
  await cloudUpsert("coaching_exams", examToRow(newExam));
  return newExam;
}

export async function updateCoachingExam(id: string, updates: Partial<CoachingExam>): Promise<void> {
  const current = loadLocalData<CoachingExam>(LOCAL_KEY_EXAMS, DEFAULT_EXAMS);
  const index = current.findIndex((e) => e.id === id);
  if (index === -1) return;

  const prevCoachingId = current[index].coachingId;
  const now = new Date().toISOString();
  current[index] = { ...current[index], ...updates, updatedAt: now };
  saveLocalData(LOCAL_KEY_EXAMS, current);
  await cloudUpsert("coaching_exams", examToRow(current[index]));

  // Keep child test series aligned when an exam folder is moved to another coaching.
  if (updates.coachingId && updates.coachingId !== prevCoachingId) {
    const series = loadLocalData<CoachingTestSeries>(LOCAL_KEY_SERIES, DEFAULT_SERIES);
    const affected: CoachingTestSeries[] = [];
    const nextSeries = series.map((s) => {
      if (s.examId !== id) return s;
      const updated = { ...s, coachingId: updates.coachingId!, updatedAt: now };
      affected.push(updated);
      return updated;
    });
    if (affected.length > 0) {
      saveLocalData(LOCAL_KEY_SERIES, nextSeries);
      for (const s of affected) {
        await cloudUpsert("coaching_test_series", seriesToRow(s));
      }
    }
  }
}

export async function deleteCoachingExam(id: string): Promise<{ success: boolean; message: string }> {
  const current = loadLocalData<CoachingExam>(LOCAL_KEY_EXAMS, DEFAULT_EXAMS);
  const updated = current.filter((e) => e.id !== id);
  saveLocalData(LOCAL_KEY_EXAMS, updated);

  const series = loadLocalData<CoachingTestSeries>(LOCAL_KEY_SERIES, DEFAULT_SERIES);
  const filteredSeries = series.filter((s) => s.examId !== id);
  saveLocalData(LOCAL_KEY_SERIES, filteredSeries);

  await cloudDelete("coaching_test_series", "exam_id", id);
  await cloudDelete("coaching_exams", "id", id);

  return { success: true, message: "Test series deleted successfully" };
}

// ── Test Series ──────────────────────────────────────────────────────────────

export async function fetchCoachingTestSeries(
  coachingId?: string,
  examId?: string
): Promise<CoachingTestSeries[]> {
  const local = loadLocalData<CoachingTestSeries>(LOCAL_KEY_SERIES, DEFAULT_SERIES);
  const cloud = await fetchFromCloud("coaching_test_series", mapSeriesRow, local, seriesToRow);
  let result = cloud ?? local;
  saveLocalData(LOCAL_KEY_SERIES, result);
  if (coachingId) {
    result = result.filter((s) => s.coachingId === coachingId);
  }
  if (examId) {
    result = result.filter((s) => s.examId === examId);
  }
  return result;
}

export function subscribeToCoachingTestSeries(
  coachingId: string | undefined,
  examId: string | undefined,
  callback: (series: CoachingTestSeries[]) => void
): () => void {
  return subscribeHierarchy(
    "coaching_test_series",
    async () => callback(await fetchCoachingTestSeries(coachingId, examId)),
    () => {
      let all = loadLocalData<CoachingTestSeries>(LOCAL_KEY_SERIES, DEFAULT_SERIES);
      if (coachingId) all = all.filter((s) => s.coachingId === coachingId);
      if (examId) all = all.filter((s) => s.examId === examId);
      callback(all);
    }
  );
}

export async function addCoachingTestSeries(
  item: Omit<CoachingTestSeries, "id" | "createdAt" | "updatedAt">
): Promise<CoachingTestSeries> {
  const current = loadLocalData<CoachingTestSeries>(LOCAL_KEY_SERIES, DEFAULT_SERIES);
  const now = new Date().toISOString();
  const id = `series_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const newSeries: CoachingTestSeries = {
    ...item,
    id,
    createdAt: now,
    updatedAt: now,
  };

  current.push(newSeries);
  saveLocalData(LOCAL_KEY_SERIES, current);
  await cloudUpsert("coaching_test_series", seriesToRow(newSeries));
  return newSeries;
}

export async function updateCoachingTestSeries(
  id: string,
  updates: Partial<CoachingTestSeries>
): Promise<void> {
  const current = loadLocalData<CoachingTestSeries>(LOCAL_KEY_SERIES, DEFAULT_SERIES);
  const index = current.findIndex((s) => s.id === id);
  if (index === -1) return;

  const now = new Date().toISOString();
  current[index] = { ...current[index], ...updates, updatedAt: now };
  saveLocalData(LOCAL_KEY_SERIES, current);
  await cloudUpsert("coaching_test_series", seriesToRow(current[index]));
}

export async function deleteCoachingTestSeries(id: string): Promise<{ success: boolean; message: string }> {
  const current = loadLocalData<CoachingTestSeries>(LOCAL_KEY_SERIES, DEFAULT_SERIES);
  const updated = current.filter((s) => s.id !== id);
  saveLocalData(LOCAL_KEY_SERIES, updated);
  await cloudDelete("coaching_test_series", "id", id);
  return { success: true, message: "Test name series deleted successfully" };
}

// ── Reordering helpers (persisted locally + cloud display_order) ─────────────

function applyOrderedIds<T extends { id: string; order: number; updatedAt: string }>(
  items: T[],
  orderedIds: string[],
  inScope: (item: T) => boolean
): { nextAll: T[]; changed: T[] } {
  const rank = new Map(orderedIds.map((id, idx) => [id, idx]));
  const scoped = items.filter(inScope).sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER;
    const rb = rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return (a.order || 0) - (b.order || 0);
  });
  const now = new Date().toISOString();
  const updatedById = new Map<string, T>();
  const changed: T[] = [];
  scoped.forEach((item, idx) => {
    if (item.order !== idx) {
      const next = { ...item, order: idx, updatedAt: now };
      updatedById.set(item.id, next);
      changed.push(next);
    } else {
      updatedById.set(item.id, item);
    }
  });
  const nextAll = items.map((item) => updatedById.get(item.id) ?? item);
  return { nextAll, changed };
}

export async function reorderCoachings(orderedIds: string[]): Promise<void> {
  const current = loadLocalData<Coaching>(LOCAL_KEY_COACHING, DEFAULT_COACHINGS);
  const { nextAll, changed } = applyOrderedIds(current, orderedIds, () => true);
  if (changed.length === 0) return;
  saveLocalData(LOCAL_KEY_COACHING, nextAll);
  for (const c of changed) await cloudUpsert("coachings", coachingToRow(c));
}

export async function reorderCoachingExams(coachingId: string, orderedIds: string[]): Promise<void> {
  const current = loadLocalData<CoachingExam>(LOCAL_KEY_EXAMS, DEFAULT_EXAMS);
  const { nextAll, changed } = applyOrderedIds(current, orderedIds, (e) => e.coachingId === coachingId);
  if (changed.length === 0) return;
  saveLocalData(LOCAL_KEY_EXAMS, nextAll);
  for (const e of changed) await cloudUpsert("coaching_exams", examToRow(e));
}

export async function reorderCoachingTestSeries(
  coachingId: string,
  examId: string,
  orderedIds: string[]
): Promise<void> {
  const current = loadLocalData<CoachingTestSeries>(LOCAL_KEY_SERIES, DEFAULT_SERIES);
  const { nextAll, changed } = applyOrderedIds(
    current,
    orderedIds,
    (s) => s.coachingId === coachingId && s.examId === examId
  );
  if (changed.length === 0) return;
  saveLocalData(LOCAL_KEY_SERIES, nextAll);
  for (const s of changed) await cloudUpsert("coaching_test_series", seriesToRow(s));
}
