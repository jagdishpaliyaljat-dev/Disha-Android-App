import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { generateRoomCode, getBattleQuestions } from "./realtimeBattleService";
import type { BattleCategory, BattleQuestion, QuestionSourceType } from "../components/battle/types";

export type ScheduledBattleStatus = "scheduled" | "live" | "completed" | "cancelled";

export interface ScheduledBattle {
  id: string;
  roomCode: string;
  title: string;
  category: BattleCategory;
  questionSource: QuestionSourceType;
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
  questionCount: number;
  timePerQuestionSec: number;
  questions: BattleQuestion[];
  scheduledAt: string; // ISO timestamp
  status: ScheduledBattleStatus;
  allowLateJoin: boolean;
  createdByEmail?: string;
  startedAt?: string;
  endedAt?: string;
  createdAt: string;
}

export interface ScheduledBattlePosition {
  phase: "upcoming" | "live" | "ended";
  startsInSec: number;
  currentQuestionIndex: number;
  timeRemainingSec: number;
  isInRevealWindow: boolean;
  elapsedSec: number;
  totalDurationSec: number;
}

const LOCAL_SCHEDULE_KEY = "disha2020_scheduled_battles_v1";
export const REVEAL_WINDOW_SEC = 4; // matches ~3.5s reveal + transition buffer
const PUBLIC_SCHEDULED_BATTLE_COLUMNS =
  "id, room_code, title, category, question_source, subject_id, chapter_id, topic_id, question_count, time_per_question_sec, questions, scheduled_at, status, allow_late_join, started_at, ended_at, created_at, updated_at";

function mapDbRow(row: any): ScheduledBattle {
  return {
    id: String(row.id),
    roomCode: String(row.room_code || "").toUpperCase(),
    title: String(row.title || "Live Battle"),
    category: (row.category || "all") as BattleCategory,
    questionSource: (row.question_source || "curated") as QuestionSourceType,
    subjectId: row.subject_id || undefined,
    chapterId: row.chapter_id || undefined,
    topicId: row.topic_id || undefined,
    questionCount: Number(row.question_count || 30),
    timePerQuestionSec: Number(row.time_per_question_sec || 10),
    questions: Array.isArray(row.questions) ? row.questions : [],
    scheduledAt: row.scheduled_at,
    status: (row.status || "scheduled") as ScheduledBattleStatus,
    allowLateJoin: row.allow_late_join !== false,
    createdByEmail: row.created_by_email || undefined,
    startedAt: row.started_at || undefined,
    endedAt: row.ended_at || undefined,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function loadLocalScheduledBattles(): ScheduledBattle[] {
  try {
    if (typeof window === "undefined" || !window.localStorage) return [];
    const raw = window.localStorage.getItem(LOCAL_SCHEDULE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalScheduledBattles(items: ScheduledBattle[]): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(LOCAL_SCHEDULE_KEY, JSON.stringify(items.slice(0, 30)));
    }
  } catch {}
}

/**
 * Computes exact live position of a scheduled battle at `nowMs`.
 * Supports automatic start at `scheduledAt` and accurate mid-battle late-join.
 */
export function computeScheduledBattlePosition(
  battle: Pick<ScheduledBattle, "scheduledAt" | "startedAt" | "status" | "questionCount" | "timePerQuestionSec" | "questions">,
  nowMs: number = Date.now()
): ScheduledBattlePosition {
  const totalQ = Math.max(1, battle.questions?.length || battle.questionCount || 1);
  const qTimeSec = Math.max(5, battle.timePerQuestionSec || 10);
  const slotSec = qTimeSec + REVEAL_WINDOW_SEC;
  const totalDurationSec = totalQ * slotSec;

  if (battle.status === "completed" || battle.status === "cancelled") {
    return {
      phase: "ended",
      startsInSec: 0,
      currentQuestionIndex: totalQ - 1,
      timeRemainingSec: 0,
      isInRevealWindow: false,
      elapsedSec: totalDurationSec,
      totalDurationSec,
    };
  }

  const startAnchorIso = battle.status === "live" && battle.startedAt ? battle.startedAt : battle.scheduledAt;
  const startMs = Date.parse(startAnchorIso);
  if (!Number.isFinite(startMs)) {
    return {
      phase: battle.status === "live" ? "live" : "upcoming",
      startsInSec: 0,
      currentQuestionIndex: 0,
      timeRemainingSec: qTimeSec,
      isInRevealWindow: false,
      elapsedSec: 0,
      totalDurationSec,
    };
  }

  if (nowMs < startMs && battle.status !== "live") {
    return {
      phase: "upcoming",
      startsInSec: Math.max(1, Math.ceil((startMs - nowMs) / 1000)),
      currentQuestionIndex: 0,
      timeRemainingSec: qTimeSec,
      isInRevealWindow: false,
      elapsedSec: 0,
      totalDurationSec,
    };
  }

  const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  if (elapsedSec >= totalDurationSec) {
    return {
      phase: "ended",
      startsInSec: 0,
      currentQuestionIndex: totalQ - 1,
      timeRemainingSec: 0,
      isInRevealWindow: false,
      elapsedSec: totalDurationSec,
      totalDurationSec,
    };
  }

  const currentQuestionIndex = Math.min(totalQ - 1, Math.floor(elapsedSec / slotSec));
  const secIntoSlot = elapsedSec % slotSec;
  const isInRevealWindow = secIntoSlot >= qTimeSec;
  const timeRemainingSec = isInRevealWindow ? 0 : Math.max(1, qTimeSec - secIntoSlot);

  return {
    phase: "live",
    startsInSec: 0,
    currentQuestionIndex,
    timeRemainingSec,
    isInRevealWindow,
    elapsedSec,
    totalDurationSec,
  };
}

function applyTimeTransitions(list: ScheduledBattle[], nowMs = Date.now()): ScheduledBattle[] {
  return list.map((b) => {
    if (b.status === "cancelled" || b.status === "completed") return b;
    const pos = computeScheduledBattlePosition(b, nowMs);
    if (pos.phase === "live" && b.status === "scheduled") {
      return { ...b, status: "live", startedAt: b.startedAt || b.scheduledAt };
    }
    if (pos.phase === "ended") {
      return { ...b, status: "completed", endedAt: b.endedAt || new Date(nowMs).toISOString() };
    }
    return b;
  });
}

let activeScheduledBattlesFetch: Promise<ScheduledBattle[]> | null = null;

export async function fetchScheduledBattles(): Promise<ScheduledBattle[]> {
  if (activeScheduledBattlesFetch) {
    return activeScheduledBattlesFetch;
  }

  activeScheduledBattlesFetch = (async () => {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.rpc("sync_and_get_scheduled_battles");
        if (!error && Array.isArray(data)) {
          const mapped = applyTimeTransitions(data.map(mapDbRow));
          saveLocalScheduledBattles(mapped);
          return mapped;
        }

        // Direct table fallback if RPC is not yet deployed (explicit public columns; never expose created_by_email)
        const { data: rows, error: selErr } = await supabase
          .from("scheduled_battles")
          .select(PUBLIC_SCHEDULED_BATTLE_COLUMNS)
          .in("status", ["scheduled", "live", "completed"])
          .order("scheduled_at", { ascending: true })
          .limit(40);
        if (!selErr && Array.isArray(rows)) {
          const mapped = applyTimeTransitions(rows.map(mapDbRow));
          saveLocalScheduledBattles(mapped);
          return mapped;
        }
      } catch (err) {
        console.warn("[ScheduledBattle] Supabase fetch fallback:", err);
      }
    }

    const local = applyTimeTransitions(loadLocalScheduledBattles());
    saveLocalScheduledBattles(local);
    return local;
  })().finally(() => {
    activeScheduledBattlesFetch = null;
  });

  return activeScheduledBattlesFetch;
}

/**
 * Look up a non-ended scheduled battle by its room code (checks live RPC + local cache).
 */
export async function fetchScheduledBattleByRoomCode(roomCode: string): Promise<ScheduledBattle | null> {
  const normalized = (roomCode || "").toUpperCase().trim();
  if (!normalized || normalized.length < 4) return null;
  const list = await fetchScheduledBattles();
  return (
    list.find(
      (b) => b.roomCode === normalized && (b.status === "scheduled" || b.status === "live")
    ) || null
  );
}

export async function createScheduledBattle(params: {
  title: string;
  category?: BattleCategory;
  questionSource?: QuestionSourceType;
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
  questionCount: number;
  timePerQuestionSec: number;
  scheduledAt: string;
  allowLateJoin?: boolean;
  createdByEmail?: string;
}): Promise<{ success: boolean; battle?: ScheduledBattle; error?: string }> {
  const title = params.title.trim();
  if (!title) return { success: false, error: "Battle title is required." };
  if (!params.scheduledAt || Number.isNaN(Date.parse(params.scheduledAt))) {
    return { success: false, error: "Valid scheduled date & time is required." };
  }

  const roomCode = generateRoomCode();
  const qCount = Math.min(200, Math.max(1, Number(params.questionCount) || 30));
  const tPerQ = Math.min(120, Math.max(5, Number(params.timePerQuestionSec) || 10));
  const category = params.category || "all";
  const questionSource = params.questionSource || "curated";

  const sampledQuestions = getBattleQuestions({
    category,
    count: qCount,
    questionSource,
    selectedSubjectId: params.subjectId,
    selectedChapterId: params.chapterId,
    selectedTopicId: params.topicId,
  });

  const nowIso = new Date().toISOString();
  const isAlreadyDue = Date.parse(params.scheduledAt) <= Date.now();
  const initialStatus: ScheduledBattleStatus = isAlreadyDue ? "live" : "scheduled";

  if (isSupabaseConfigured()) {
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from("scheduled_battles")
        .insert({
          room_code: roomCode,
          title,
          category,
          question_source: questionSource,
          subject_id: params.subjectId || null,
          chapter_id: params.chapterId || null,
          topic_id: params.topicId || null,
          question_count: sampledQuestions.length,
          time_per_question_sec: tPerQ,
          questions: sampledQuestions,
          scheduled_at: new Date(params.scheduledAt).toISOString(),
          status: initialStatus,
          started_at: isAlreadyDue ? params.scheduledAt : null,
          allow_late_join: params.allowLateJoin !== false,
          created_by: userRes?.user?.id || null,
          created_by_email: params.createdByEmail || "Admin",
        })
        .select(PUBLIC_SCHEDULED_BATTLE_COLUMNS)
        .single();

      if (error) {
        return { success: false, error: error.message };
      }

      const mapped = mapDbRow(data);
      const local = loadLocalScheduledBattles();
      saveLocalScheduledBattles([mapped, ...local]);
      return { success: true, battle: mapped };
    } catch (err: any) {
      return { success: false, error: err?.message || "Failed to schedule battle" };
    }
  }

  const localBattle: ScheduledBattle = {
    id: `sb_${Date.now()}`,
    roomCode,
    title,
    category,
    questionSource,
    subjectId: params.subjectId,
    chapterId: params.chapterId,
    topicId: params.topicId,
    questionCount: sampledQuestions.length,
    timePerQuestionSec: tPerQ,
    questions: sampledQuestions,
    scheduledAt: new Date(params.scheduledAt).toISOString(),
    status: initialStatus,
    allowLateJoin: params.allowLateJoin !== false,
    createdByEmail: params.createdByEmail || "admin",
    startedAt: isAlreadyDue ? params.scheduledAt : undefined,
    createdAt: nowIso,
  };
  const local = loadLocalScheduledBattles();
  saveLocalScheduledBattles([localBattle, ...local]);
  return { success: true, battle: localBattle };
}

export async function updateScheduledBattleStatus(
  id: string,
  status: ScheduledBattleStatus
): Promise<{ success: boolean; error?: string }> {
  const nowIso = new Date().toISOString();
  if (isSupabaseConfigured()) {
    try {
      const patch: Record<string, any> = { status, updated_at: nowIso };
      if (status === "live") patch.started_at = nowIso;
      if (status === "completed" || status === "cancelled") patch.ended_at = nowIso;
      const { error } = await supabase.from("scheduled_battles").update(patch).eq("id", id);
      if (error) return { success: false, error: error.message };
    } catch (err: any) {
      return { success: false, error: err?.message || "Failed to update status" };
    }
  }

  const updated = loadLocalScheduledBattles().map((b) =>
    b.id === id
      ? {
          ...b,
          status,
          startedAt: status === "live" ? nowIso : b.startedAt,
          endedAt: status === "completed" || status === "cancelled" ? nowIso : b.endedAt,
        }
      : b
  );
  saveLocalScheduledBattles(updated);
  return { success: true };
}

export async function deleteScheduledBattle(id: string): Promise<{ success: boolean; error?: string }> {
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from("scheduled_battles").delete().eq("id", id);
      if (error) return { success: false, error: error.message };
    } catch (err: any) {
      return { success: false, error: err?.message || "Failed to delete scheduled battle" };
    }
  }
  saveLocalScheduledBattles(loadLocalScheduledBattles().filter((b) => b.id !== id));
  return { success: true };
}

export function subscribeToScheduledBattles(onChange: () => void): () => void {
  if (!isSupabaseConfigured()) return () => {};
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribed = false;
  const scheduleRefresh = () => {
    if (unsubscribed) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      if (!unsubscribed) onChange();
    }, 800);
  };
  try {
    const channel = supabase
      .channel(`scheduled_battles_rt_${Date.now()}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "scheduled_battles" },
        scheduleRefresh
      )
      .subscribe();
    return () => {
      unsubscribed = true;
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      try {
        supabase.removeChannel(channel);
      } catch {}
    };
  } catch {
    return () => {};
  }
}
