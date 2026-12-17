import { PYQFolder, PYQPaper } from "../types";
import { safeSetLocalStorageItem } from "./safeStorage";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { withTimeout, ADMIN_FETCH_TIMEOUT_MS } from "./timeoutRace";

const PYQ_FOLDERS_STORAGE_KEY = "remix_rajprep_pyq_folders_v1";
const DELETED_PYQ_FOLDERS_KEY = "remix_rajprep_deleted_pyq_folders_v1";

let inMemoryPYQFolders: PYQFolder[] | null = null;

export function sortPYQFolders(folders: PYQFolder[]): PYQFolder[] {
  return [...folders].sort((a, b) => {
    const ao = typeof a.sortOrder === "number" && a.sortOrder > 0 ? a.sortOrder : Number.MAX_SAFE_INTEGER;
    const bo = typeof b.sortOrder === "number" && b.sortOrder > 0 ? b.sortOrder : Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    return (a.name || "").localeCompare(b.name || "", undefined, { numeric: true, sensitivity: "base" });
  });
}

function mapRowToPYQFolder(r: any): PYQFolder {
  return {
    id: r.id,
    name: r.name || "",
    examBoard: r.exam_board || undefined,
    description: r.description || undefined,
    sortOrder: r.sort_order != null && Number(r.sort_order) > 0 ? Number(r.sort_order) : undefined,
    createdAt: r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at || undefined,
  };
}

function mapPYQFolderToRow(f: PYQFolder): any {
  return {
    id: f.id,
    name: f.name || "",
    exam_board: f.examBoard || null,
    description: f.description || null,
    sort_order: f.sortOrder ?? 0,
    created_at: f.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function getDeletedFolderIds(): string[] {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(DELETED_PYQ_FOLDERS_KEY) : null;
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function addDeletedFolderId(id: string): void {
  try {
    const ids = getDeletedFolderIds();
    if (!ids.includes(id)) {
      ids.push(id);
      safeSetLocalStorageItem(DELETED_PYQ_FOLDERS_KEY, JSON.stringify(ids));
    }
  } catch {}
}

export function loadLocalPYQFolders(): PYQFolder[] {
  if (inMemoryPYQFolders) return sortPYQFolders(inMemoryPYQFolders);
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(PYQ_FOLDERS_STORAGE_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed) ? parsed : [];
    inMemoryPYQFolders = list;
    return sortPYQFolders(list);
  } catch {
    return [];
  }
}

export function saveLocalPYQFolders(folders: PYQFolder[]): void {
  const sorted = sortPYQFolders(folders);
  inMemoryPYQFolders = sorted;
  safeSetLocalStorageItem(PYQ_FOLDERS_STORAGE_KEY, JSON.stringify(sorted));
}

export async function fetchPYQFolders(): Promise<PYQFolder[]> {
  const local = loadLocalPYQFolders();
  const deleted = new Set(getDeletedFolderIds());

  if (isSupabaseConfigured()) {
    try {
      const result: any = await withTimeout(
        supabase.from("pyq_folders").select("*").order("sort_order", { ascending: true }),
        ADMIN_FETCH_TIMEOUT_MS
      );
      const { data, error } = result ?? { data: null, error: null };
      if (!error && Array.isArray(data)) {
        const cloud = data.map(mapRowToPYQFolder).filter((f) => !deleted.has(f.id));
        const map = new Map<string, PYQFolder>();
        for (const lf of local) {
          if (!deleted.has(lf.id)) map.set(lf.id, lf);
        }
        for (const cf of cloud) {
          map.set(cf.id, cf);
        }
        const merged = sortPYQFolders(Array.from(map.values()));
        saveLocalPYQFolders(merged);
        return merged;
      }
    } catch (err) {
      console.warn("[PYQFolderStorage] Fetch warning:", err);
    }
  }

  return sortPYQFolders(local.filter((f) => !deleted.has(f.id)));
}

export async function savePYQFolder(folder: Partial<PYQFolder> & { id: string }): Promise<PYQFolder[]> {
  const current = loadLocalPYQFolders();
  const idx = current.findIndex((f) => f.id === folder.id);
  const now = new Date().toISOString();

  const updated: PYQFolder = {
    ...current[idx],
    ...folder,
    name: (folder.name ?? current[idx]?.name ?? "").trim(),
    createdAt: idx >= 0 && current[idx]?.createdAt ? current[idx].createdAt : (folder.createdAt || now),
    updatedAt: now,
  };

  const next = idx >= 0
    ? current.map((f, i) => (i === idx ? updated : f))
    : [...current, updated];

  saveLocalPYQFolders(next);

  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from("pyq_folders").upsert(mapPYQFolderToRow(updated));
      if (error) {
        console.warn("[PYQFolderStorage] Cloud upsert warning:", error.message);
      }
    } catch (err) {
      console.warn("[PYQFolderStorage] Cloud upsert exception:", err);
    }
  }

  return sortPYQFolders(next);
}

export async function deletePYQFolder(folderId: string): Promise<PYQFolder[]> {
  const next = loadLocalPYQFolders().filter((f) => f.id !== folderId);
  saveLocalPYQFolders(next);
  addDeletedFolderId(folderId);

  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from("pyq_folders").delete().eq("id", folderId);
      if (error) {
        console.warn("[PYQFolderStorage] Cloud delete warning:", error.message);
      }
    } catch (err) {
      console.warn("[PYQFolderStorage] Cloud delete exception:", err);
    }
  }

  return next;
}

export function subscribeToPYQFolders(callback: (folders: PYQFolder[]) => void): () => void {
  const deleted = new Set(getDeletedFolderIds());
  callback(sortPYQFolders(loadLocalPYQFolders().filter((f) => !deleted.has(f.id))));

  fetchPYQFolders().then(callback).catch(() => {});

  let channel: any = null;
  if (isSupabaseConfigured()) {
    try {
      channel = supabase
        .channel("public:pyq_folders_changes")
        .on("postgres_changes", { event: "*", schema: "public", table: "pyq_folders" }, () => {
          fetchPYQFolders().then(callback).catch(() => {});
        })
        .subscribe();
    } catch (err) {
      console.warn("[PYQFolderStorage] Realtime error:", err);
    }
  }

  return () => {
    if (channel) {
      try {
        supabase.removeChannel(channel);
      } catch {}
    }
  };
}

/**
 * Resolves which folder a paper belongs to:
 * 1. Explicit `paper.folderId` matching an existing folder
 * 2. Case-insensitive match between `paper.category` and an existing folder's `name`
 * 3. Virtual folder id `cat:<category>` (or `unassigned`) when no explicit folder matches
 */
export function resolvePaperFolderKey(paper: PYQPaper, folders: PYQFolder[]): string {
  if (paper.folderId && folders.some((f) => f.id === paper.folderId)) {
    return paper.folderId;
  }
  const cat = (paper.category || "").trim();
  if (cat) {
    const matched = folders.find((f) => f.name.trim().toLowerCase() === cat.toLowerCase());
    if (matched) return matched.id;
    return `cat:${cat.toLowerCase()}`;
  }
  return "unassigned";
}
