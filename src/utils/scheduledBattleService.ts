import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { generateRoomCode } from "./realtimeBattleService";
import { fetchBattleQuestionsAsync } from "./battleQuestionLoader";
import type { BattleCategory, BattlePlayer, BattleQuestion, QuestionSourceType } from "../components/battle/types";

export type ScheduledBattleStatus = "scheduled" | "live" | "completed" | "cancelled";
export type ScheduledBattleAccessMode = "all" | "logged_in" | "vip";

export interface ScheduledBattle {
  id: string;
  roomCode: string;
  title: string;
  description?: string;
  examTag?: string;
  category: BattleCategory;
  questionSource: QuestionSourceType;
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
  questionCount: number;
  timePerQuestionSec: number;
  revealWindowSec?: number;
  questions: BattleQuestion[];
  scheduledAt: string; // ISO timestamp
  status: ScheduledBattleStatus;
  allowLateJoin: boolean;
  lateJoinCutoffSec?: number | null;
  maxParticipants?: number | null; // null = Unlimited users
  accessMode?: ScheduledBattleAccessMode;
  isPinned?: boolean;
  participantCount?: number;
  resultsPublished?: boolean;
  rewardCoinsTop1?: number;
  rewardCoinsTop3?: number;
  rewardCoinsParticipation?: number;
  rewardsDistributedAt?: string;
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

export interface GuestBattleIdentity {
  guestId: string;
  guestSecret: string;
}

export interface JoinScheduledBattleResult {
  success: boolean;
  error?: string;
  code?: string;
  serverNowMs?: number;
  startsInSec?: number;
  position?: ScheduledBattlePosition;
  questions?: BattleQuestion[];
  participantCount?: number;
  participant?: {
    id: string;
    name: string;
    avatar: string;
    isGuest: boolean;
    score: number;
    streak: number;
    bestStreak: number;
    correctCount: number;
    wrongCount: number;
    answeredCount: number;
    joinedAtQuestionIdx: number;
    isLateJoin: boolean;
    answeredIndices: number[];
    lastAnswer?: BattlePlayer["lastAnswer"];
  };
  battle?: ScheduledBattle;
}

export interface SubmitScheduledAnswerResult {
  success: boolean;
  duplicate?: boolean;
  expired?: boolean;
  error?: string;
  isCorrect?: boolean;
  correctIndex?: number;
  explanation?: string;
  pointsEarned?: number;
  newScore?: number;
  newStreak?: number;
  bestStreak?: number;
  correctCount?: number;
  wrongCount?: number;
}

export interface LeaderboardEntry extends BattlePlayer {
  rank: number;
  answeredCount?: number;
  totalTimeMs?: number;
  joinedAtQuestionIdx?: number;
}

export interface ScheduledBattleLeaderboardResult {
  success: boolean;
  totalParticipants: number;
  topPlayers: LeaderboardEntry[];
  myEntry: LeaderboardEntry | null;
  serverNowMs?: number;
  error?: string;
}

export interface AdminBattleReportRow {
  rank: number;
  participant_id: string;
  display_name: string;
  is_guest: boolean;
  score: number;
  correct_count: number;
  wrong_count: number;
  best_streak: number;
  answered_count: number;
  total_time_ms: number;
  is_late_join: boolean;
  joined_at_question_idx: number;
  joined_at: string;
}

export interface AdminBattleReportResult {
  success: boolean;
  error?: string;
  summary?: {
    total_participants: number;
    guest_count: number;
    logged_in_count: number;
    late_join_count: number;
    avg_score: number;
    max_score: number;
  };
  participants?: AdminBattleReportRow[];
}

const LOCAL_SCHEDULE_KEY = "disha2020_scheduled_battles_v1";
const GUEST_IDENTITY_KEY = "disha_battle_guest_identity_v1";
export const REVEAL_WINDOW_SEC = 4; // default ~3.5s reveal + transition buffer

// Explicit non-PII columns for direct table fallback (never expose created_by or created_by_email)
const PUBLIC_SCHEDULED_BATTLE_COLUMNS =
  "id, room_code, title, category, question_source, subject_id, chapter_id, topic_id, question_count, time_per_question_sec, questions, scheduled_at, status, allow_late_join, started_at, ended_at, created_at, updated_at";

// Server clock skew offset (ms) so every client agrees on the exact live question & timer
let serverClockOffsetMs = 0;

export function updateServerClockOffset(serverNowMs: number): void {
  if (Number.isFinite(serverNowMs) && serverNowMs > 0) {
    serverClockOffsetMs = serverNowMs - Date.now();
  }
}

export function getSyncedNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

export function resetServerClockOffset(): void {
  serverClockOffsetMs = 0;
}

function makeRandomToken(len = 24): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID().replace(/-/g, "").slice(0, len);
    }
  } catch {}
  return `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`.slice(0, len);
}

let inMemoryGuestIdentity: GuestBattleIdentity | null = null;

/**
 * Persistent Guest identity stored in localStorage (with in-memory fallback) so
 * refreshing mid-battle resumes the exact same score/streak without duplicate entries.
 */
export function getOrCreateBattleGuestIdentity(): GuestBattleIdentity {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = window.localStorage.getItem(GUEST_IDENTITY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          typeof parsed?.guestId === "string" &&
          /^[A-Za-z0-9_-]{8,64}$/.test(parsed.guestId) &&
          typeof parsed?.guestSecret === "string" &&
          parsed.guestSecret.length >= 8
        ) {
          inMemoryGuestIdentity = { guestId: parsed.guestId, guestSecret: parsed.guestSecret };
          return inMemoryGuestIdentity;
        }
      }
      const created: GuestBattleIdentity = {
        guestId: `g_${makeRandomToken(20)}`,
        guestSecret: `s_${makeRandomToken(32)}`,
      };
      window.localStorage.setItem(GUEST_IDENTITY_KEY, JSON.stringify(created));
      inMemoryGuestIdentity = created;
      return created;
    }
  } catch {}
  if (!inMemoryGuestIdentity) {
    inMemoryGuestIdentity = {
      guestId: `g_${makeRandomToken(20)}`,
      guestSecret: `s_${makeRandomToken(32)}`,
    };
  }
  return inMemoryGuestIdentity;
}

function mapDbRow(row: any): ScheduledBattle {
  const revealRaw = Number(row.reveal_window_sec);
  const cutoffRaw = row.late_join_cutoff_sec;
  const maxRaw = row.max_participants;
  return {
    id: String(row.id),
    roomCode: String(row.room_code || "").toUpperCase(),
    title: String(row.title || "Live Battle"),
    description: row.description ? String(row.description) : undefined,
    examTag: row.exam_tag ? String(row.exam_tag) : undefined,
    category: (row.category || "all") as BattleCategory,
    questionSource: (row.question_source || "curated") as QuestionSourceType,
    subjectId: row.subject_id || undefined,
    chapterId: row.chapter_id || undefined,
    topicId: row.topic_id || undefined,
    questionCount: Number(row.question_count || 30),
    timePerQuestionSec: Number(row.time_per_question_sec || 10),
    revealWindowSec: Number.isFinite(revealRaw) && revealRaw >= 2 ? revealRaw : REVEAL_WINDOW_SEC,
    questions: Array.isArray(row.questions) ? row.questions : [],
    scheduledAt: row.scheduled_at,
    status: (row.status || "scheduled") as ScheduledBattleStatus,
    allowLateJoin: row.allow_late_join !== false,
    lateJoinCutoffSec: cutoffRaw === null || cutoffRaw === undefined ? null : Number(cutoffRaw),
    maxParticipants: maxRaw === null || maxRaw === undefined ? null : Number(maxRaw),
    accessMode: (row.access_mode || "all") as ScheduledBattleAccessMode,
    isPinned: row.is_pinned !== false,
    participantCount: Number.isFinite(Number(row.participant_count)) ? Number(row.participant_count) : 0,
    resultsPublished: row.results_published !== false,
    rewardCoinsTop1: Number(row.reward_coins_top1 || 0),
    rewardCoinsTop3: Number(row.reward_coins_top3 || 0),
    rewardCoinsParticipation: Number(row.reward_coins_participation || 0),
    rewardsDistributedAt: row.rewards_distributed_at || undefined,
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
      window.localStorage.setItem(LOCAL_SCHEDULE_KEY, JSON.stringify(items.slice(0, 40)));
    }
  } catch {}
}

/**
 * Computes exact live position of a scheduled battle at `nowMs`.
 * Supports automatic start at `scheduledAt`, dynamic revealWindowSec, and accurate mid-battle late-join.
 */
export function computeScheduledBattlePosition(
  battle: Pick<
    ScheduledBattle,
    "scheduledAt" | "startedAt" | "status" | "questionCount" | "timePerQuestionSec" | "questions" | "revealWindowSec"
  >,
  nowMs: number = getSyncedNowMs()
): ScheduledBattlePosition {
  const totalQ = Math.max(1, battle.questions?.length || battle.questionCount || 1);
  const qTimeSec = Math.max(5, battle.timePerQuestionSec || 10);
  const revealSec = Math.max(2, Number(battle.revealWindowSec) || REVEAL_WINDOW_SEC);
  const slotSec = qTimeSec + revealSec;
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

function applyTimeTransitions(list: ScheduledBattle[], nowMs = getSyncedNowMs()): ScheduledBattle[] {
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

/**
 * Returns the highest-priority pinned LIVE or upcoming battle for Home / Live Tests banners.
 */
export function pickFeaturedScheduledBattle(
  battles: ScheduledBattle[],
  nowMs: number = getSyncedNowMs()
): ScheduledBattle | null {
  const eligible = battles.filter((b) => {
    if (b.status === "cancelled" || b.status === "completed") return false;
    const pos = computeScheduledBattlePosition(b, nowMs);
    if (pos.phase === "ended") return false;
    if (pos.phase === "live") return true;
    // Show upcoming battles starting within the next 24 hours
    return pos.startsInSec <= 24 * 60 * 60;
  });
  if (eligible.length === 0) return null;
  eligible.sort((a, b) => {
    const posA = computeScheduledBattlePosition(a, nowMs);
    const posB = computeScheduledBattlePosition(b, nowMs);
    if (posA.phase === "live" && posB.phase !== "live") return -1;
    if (posB.phase === "live" && posA.phase !== "live") return 1;
    if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
    return Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt);
  });
  return eligible[0];
}

export interface CreateScheduledBattleParams {
  title: string;
  description?: string;
  examTag?: string;
  category?: BattleCategory;
  questionSource?: QuestionSourceType;
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
  selectedQuestionIds?: string[];
  customQuestions?: BattleQuestion[];
  questionCount: number;
  timePerQuestionSec: number;
  revealWindowSec?: number;
  scheduledAt: string;
  allowLateJoin?: boolean;
  lateJoinCutoffSec?: number | null;
  maxParticipants?: number | null;
  accessMode?: ScheduledBattleAccessMode;
  isPinned?: boolean;
  rewardCoinsTop1?: number;
  rewardCoinsTop3?: number;
  rewardCoinsParticipation?: number;
  createdByEmail?: string;
}

export async function createScheduledBattle(
  params: CreateScheduledBattleParams
): Promise<{ success: boolean; battle?: ScheduledBattle; warning?: string; error?: string }> {
  const title = params.title.trim();
  if (!title) return { success: false, error: "Battle title is required." };
  if (!params.scheduledAt || Number.isNaN(Date.parse(params.scheduledAt))) {
    return { success: false, error: "Valid scheduled date & time is required." };
  }

  const roomCode = generateRoomCode();
  const qCount = Math.min(200, Math.max(1, Number(params.questionCount) || 30));
  const tPerQ = Math.min(120, Math.max(5, Number(params.timePerQuestionSec) || 10));
  const revealSec = Math.min(15, Math.max(2, Number(params.revealWindowSec) || REVEAL_WINDOW_SEC));
  const category = params.category || "all";
  const questionSource = params.questionSource || "curated";

  let sampledQuestions: BattleQuestion[] = [];
  let warning: string | undefined;

  if (Array.isArray(params.customQuestions) && params.customQuestions.length > 0) {
    sampledQuestions = params.customQuestions.slice(0, 200);
  } else {
    const fetchRes = await fetchBattleQuestionsAsync({
      category,
      count: qCount,
      questionSource,
      selectedSubjectId: params.subjectId,
      selectedChapterId: params.chapterId,
      selectedTopicId: params.topicId,
      selectedQuestionIds: params.selectedQuestionIds,
      preferDirectCloud: true,
      allowFallback: false,
    });
    if (fetchRes.error || fetchRes.questions.length === 0) {
      return {
        success: false,
        error: fetchRes.error || "चुने हुए source में कोई valid question नहीं मिला।",
      };
    }
    sampledQuestions = fetchRes.questions;
    warning = fetchRes.warning;
  }

  if (sampledQuestions.length === 0) {
    return { success: false, error: "Battle बनाने के लिए कम से कम 1 valid question ज़रूरी है।" };
  }

  const nowIso = new Date().toISOString();
  const scheduledIso = new Date(params.scheduledAt).toISOString();
  const isAlreadyDue = Date.parse(scheduledIso) <= Date.now();
  const initialStatus: ScheduledBattleStatus = isAlreadyDue ? "live" : "scheduled";

  if (isSupabaseConfigured()) {
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const fullPayload: Record<string, any> = {
        room_code: roomCode,
        title,
        description: params.description?.trim() || null,
        exam_tag: params.examTag?.trim() || null,
        category,
        question_source: questionSource,
        subject_id: params.subjectId || null,
        chapter_id: params.chapterId || null,
        topic_id: params.topicId || null,
        question_count: sampledQuestions.length,
        time_per_question_sec: tPerQ,
        reveal_window_sec: revealSec,
        questions: sampledQuestions,
        scheduled_at: scheduledIso,
        status: initialStatus,
        started_at: isAlreadyDue ? scheduledIso : null,
        allow_late_join: params.allowLateJoin !== false,
        late_join_cutoff_sec:
          params.lateJoinCutoffSec && params.lateJoinCutoffSec > 0 ? Math.round(params.lateJoinCutoffSec) : null,
        max_participants:
          params.maxParticipants && params.maxParticipants >= 2 ? Math.round(params.maxParticipants) : null,
        access_mode: params.accessMode || "all",
        is_pinned: params.isPinned !== false,
        reward_coins_top1: Math.max(0, Math.min(5000, Math.round(Number(params.rewardCoinsTop1) || 0))),
        reward_coins_top3: Math.max(0, Math.min(2000, Math.round(Number(params.rewardCoinsTop3) || 0))),
        reward_coins_participation: Math.max(0, Math.min(500, Math.round(Number(params.rewardCoinsParticipation) || 0))),
        created_by: userRes?.user?.id || null,
        created_by_email: params.createdByEmail || null,
      };

      let { data, error } = await supabase
        .from("scheduled_battles")
        .insert(fullPayload)
        .select("*")
        .single();

      // Fallback if 20261233 columns are not migrated on a staging DB yet
      if (error && /column .* does not exist/i.test(error.message || "")) {
        const legacyPayload = {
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
          scheduled_at: scheduledIso,
          status: initialStatus,
          started_at: isAlreadyDue ? scheduledIso : null,
          allow_late_join: params.allowLateJoin !== false,
          created_by: userRes?.user?.id || null,
        };
        const retry = await supabase
          .from("scheduled_battles")
          .insert(legacyPayload)
          .select(PUBLIC_SCHEDULED_BATTLE_COLUMNS)
          .single();
        data = retry.data;
        error = retry.error;
      }

      if (error) {
        return { success: false, error: error.message };
      }

      const mapped = mapDbRow(data);
      const local = loadLocalScheduledBattles();
      saveLocalScheduledBattles([mapped, ...local]);
      return { success: true, battle: mapped, warning };
    } catch (err: any) {
      return { success: false, error: err?.message || "Failed to schedule battle" };
    }
  }

  const localBattle: ScheduledBattle = {
    id: `sb_${Date.now()}`,
    roomCode,
    title,
    description: params.description?.trim() || undefined,
    examTag: params.examTag?.trim() || undefined,
    category,
    questionSource,
    subjectId: params.subjectId,
    chapterId: params.chapterId,
    topicId: params.topicId,
    questionCount: sampledQuestions.length,
    timePerQuestionSec: tPerQ,
    revealWindowSec: revealSec,
    questions: sampledQuestions,
    scheduledAt: scheduledIso,
    status: initialStatus,
    allowLateJoin: params.allowLateJoin !== false,
    lateJoinCutoffSec: params.lateJoinCutoffSec ?? null,
    maxParticipants: params.maxParticipants ?? null,
    accessMode: params.accessMode || "all",
    isPinned: params.isPinned !== false,
    participantCount: 0,
    rewardCoinsTop1: Number(params.rewardCoinsTop1 || 0),
    rewardCoinsTop3: Number(params.rewardCoinsTop3 || 0),
    rewardCoinsParticipation: Number(params.rewardCoinsParticipation || 0),
    startedAt: isAlreadyDue ? scheduledIso : undefined,
    createdAt: nowIso,
  };
  const local = loadLocalScheduledBattles();
  saveLocalScheduledBattles([localBattle, ...local]);
  return { success: true, battle: localBattle, warning };
}

export async function updateScheduledBattle(
  id: string,
  patch: Partial<{
    title: string;
    description: string;
    examTag: string;
    category: BattleCategory;
    questionSource: QuestionSourceType;
    subjectId: string | null;
    chapterId: string | null;
    topicId: string | null;
    scheduledAt: string;
    timePerQuestionSec: number;
    revealWindowSec: number;
    allowLateJoin: boolean;
    lateJoinCutoffSec: number | null;
    maxParticipants: number | null;
    accessMode: ScheduledBattleAccessMode;
    isPinned: boolean;
    rewardCoinsTop1: number;
    rewardCoinsTop3: number;
    rewardCoinsParticipation: number;
    questions: BattleQuestion[];
  }>
): Promise<{ success: boolean; error?: string }> {
  const nowIso = new Date().toISOString();
  if (isSupabaseConfigured()) {
    try {
      const dbPatch: Record<string, any> = { updated_at: nowIso };
      if (patch.title !== undefined) dbPatch.title = patch.title.trim();
      if (patch.description !== undefined) dbPatch.description = patch.description.trim() || null;
      if (patch.examTag !== undefined) dbPatch.exam_tag = patch.examTag.trim() || null;
      if (patch.category !== undefined) dbPatch.category = patch.category;
      if (patch.questionSource !== undefined) dbPatch.question_source = patch.questionSource;
      if (patch.subjectId !== undefined) dbPatch.subject_id = patch.subjectId || null;
      if (patch.chapterId !== undefined) dbPatch.chapter_id = patch.chapterId || null;
      if (patch.topicId !== undefined) dbPatch.topic_id = patch.topicId || null;
      if (patch.scheduledAt !== undefined) dbPatch.scheduled_at = new Date(patch.scheduledAt).toISOString();
      if (patch.timePerQuestionSec !== undefined) dbPatch.time_per_question_sec = Math.min(120, Math.max(5, patch.timePerQuestionSec));
      if (patch.revealWindowSec !== undefined) dbPatch.reveal_window_sec = Math.min(15, Math.max(2, patch.revealWindowSec));
      if (patch.allowLateJoin !== undefined) dbPatch.allow_late_join = patch.allowLateJoin;
      if (patch.lateJoinCutoffSec !== undefined) dbPatch.late_join_cutoff_sec = patch.lateJoinCutoffSec;
      if (patch.maxParticipants !== undefined) dbPatch.max_participants = patch.maxParticipants;
      if (patch.accessMode !== undefined) dbPatch.access_mode = patch.accessMode;
      if (patch.isPinned !== undefined) dbPatch.is_pinned = patch.isPinned;
      if (patch.rewardCoinsTop1 !== undefined) dbPatch.reward_coins_top1 = Math.max(0, Math.min(5000, Math.round(patch.rewardCoinsTop1)));
      if (patch.rewardCoinsTop3 !== undefined) dbPatch.reward_coins_top3 = Math.max(0, Math.min(2000, Math.round(patch.rewardCoinsTop3)));
      if (patch.rewardCoinsParticipation !== undefined) dbPatch.reward_coins_participation = Math.max(0, Math.min(500, Math.round(patch.rewardCoinsParticipation)));
      if (patch.questions !== undefined) {
        if (!Array.isArray(patch.questions) || patch.questions.length === 0) {
          return { success: false, error: "Battle में कम से कम 1 valid question होना ज़रूरी है।" };
        }
        dbPatch.questions = patch.questions;
        dbPatch.question_count = patch.questions.length;
      }

      const { data: updatedRows, error } = await supabase
        .from("scheduled_battles")
        .update(dbPatch)
        .eq("id", id)
        .select("id");
      if (error) return { success: false, error: error.message };
      if (!updatedRows || updatedRows.length === 0) {
        return { success: false, error: "Battle update नहीं हो सका (permission denied या battle नहीं मिला)।" };
      }
    } catch (err: any) {
      return { success: false, error: err?.message || "Failed to update scheduled battle" };
    }
  } else if (patch.questions !== undefined && (!Array.isArray(patch.questions) || patch.questions.length === 0)) {
    return { success: false, error: "Battle में कम से कम 1 valid question होना ज़रूरी है।" };
  }

  const updated = loadLocalScheduledBattles().map((b) =>
    b.id === id
      ? {
          ...b,
          ...patch,
          subjectId: patch.subjectId === null ? undefined : patch.subjectId ?? b.subjectId,
          chapterId: patch.chapterId === null ? undefined : patch.chapterId ?? b.chapterId,
          topicId: patch.topicId === null ? undefined : patch.topicId ?? b.topicId,
          questionCount: patch.questions ? patch.questions.length : b.questionCount,
        }
      : b
  );
  saveLocalScheduledBattles(updated);
  return { success: true };
}

export async function cloneScheduledBattle(
  battle: ScheduledBattle,
  newScheduledAtIso: string
): Promise<{ success: boolean; battle?: ScheduledBattle; warning?: string; error?: string }> {
  return createScheduledBattle({
    title: `${battle.title} (Copy)`,
    description: battle.description,
    examTag: battle.examTag,
    category: battle.category,
    questionSource: battle.questionSource,
    subjectId: battle.subjectId,
    chapterId: battle.chapterId,
    topicId: battle.topicId,
    customQuestions: battle.questions.length > 0 ? battle.questions : undefined,
    questionCount: battle.questionCount,
    timePerQuestionSec: battle.timePerQuestionSec,
    revealWindowSec: battle.revealWindowSec,
    scheduledAt: newScheduledAtIso,
    allowLateJoin: battle.allowLateJoin,
    lateJoinCutoffSec: battle.lateJoinCutoffSec,
    maxParticipants: battle.maxParticipants,
    accessMode: battle.accessMode,
    isPinned: battle.isPinned,
    rewardCoinsTop1: battle.rewardCoinsTop1,
    rewardCoinsTop3: battle.rewardCoinsTop3,
    rewardCoinsParticipation: battle.rewardCoinsParticipation,
  });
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

/**
 * Authoritative server join for Mega Scheduled Battles (supports unlimited users, Guests,
 * exact server clock sync, anti-cheat masked questions, late-join & seamless resume).
 */
export async function joinScheduledBattle(
  battleId: string,
  displayName: string,
  avatar: string
): Promise<JoinScheduledBattleResult> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: "Supabase not configured", code: "FALLBACK_LOCAL" };
  }
  try {
    const guest = getOrCreateBattleGuestIdentity();
    const { data, error } = await supabase.rpc("join_scheduled_battle", {
      p_battle_id: battleId,
      p_display_name: (displayName || "Player").trim().slice(0, 40),
      p_avatar: (avatar || "").slice(0, 500),
      p_guest_id: guest.guestId,
      p_guest_secret: guest.guestSecret,
    });
    if (error) {
      // If RPC isn't deployed yet on an older DB, signal caller to fall back cleanly
      if (/could not find the function|does not exist/i.test(error.message || "")) {
        return { success: false, error: error.message, code: "FALLBACK_LOCAL" };
      }
      return { success: false, error: error.message };
    }
    if (!data || !data.success) {
      if (data?.server_now_ms) updateServerClockOffset(Number(data.server_now_ms));
      return {
        success: false,
        error: data?.error || "Could not join battle",
        code: data?.code,
        serverNowMs: data?.server_now_ms ? Number(data.server_now_ms) : undefined,
        startsInSec: data?.starts_in_sec ? Number(data.starts_in_sec) : undefined,
      };
    }

    if (data.server_now_ms) {
      updateServerClockOffset(Number(data.server_now_ms));
    }

    return {
      success: true,
      serverNowMs: Number(data.server_now_ms || Date.now()),
      position: data.position as ScheduledBattlePosition,
      questions: Array.isArray(data.questions) ? data.questions : [],
      participantCount: Number(data.participant_count || 1),
      participant: data.participant,
      battle: data.battle ? mapDbRow(data.battle) : undefined,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Join failed" };
  }
}

/**
 * Atomic, idempotent server-scored answer submission (anti-cheat verified).
 */
export async function submitScheduledBattleAnswer(params: {
  battleId: string;
  questionIndex: number;
  selectedOption: number;
  timeTakenMs: number;
}): Promise<SubmitScheduledAnswerResult> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: "Supabase not configured" };
  }
  try {
    const guest = getOrCreateBattleGuestIdentity();
    const { data, error } = await supabase.rpc("submit_scheduled_battle_answer", {
      p_battle_id: params.battleId,
      p_question_index: params.questionIndex,
      p_selected_option: params.selectedOption,
      p_time_taken_ms: Math.max(0, Math.round(params.timeTakenMs)),
      p_guest_id: guest.guestId,
      p_guest_secret: guest.guestSecret,
    });
    if (error) return { success: false, error: error.message };
    if (!data?.success) {
      return {
        success: false,
        expired: Boolean(data?.expired),
        error: data?.error || "Answer submission rejected",
        correctIndex: typeof data?.correct_index === "number" ? data.correct_index : undefined,
        explanation: data?.explanation || undefined,
      };
    }
    return {
      success: true,
      duplicate: Boolean(data.duplicate),
      isCorrect: Boolean(data.is_correct),
      correctIndex: typeof data.correct_index === "number" ? data.correct_index : undefined,
      explanation: data.explanation || "",
      pointsEarned: Number(data.points_earned || 0),
      newScore: Number(data.new_score || 0),
      newStreak: Number(data.new_streak || 0),
      bestStreak: Number(data.best_streak || 0),
      correctCount: Number(data.correct_count || 0),
      wrongCount: Number(data.wrong_count || 0),
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Submit error" };
  }
}

/**
 * Fetches time-gated correct answer + explanation during the reveal window for skipped/timed-out questions.
 */
export async function revealScheduledBattleQuestion(
  battleId: string,
  questionIndex: number
): Promise<{ success: boolean; correctIndex?: number; explanation?: string }> {
  if (!isSupabaseConfigured()) return { success: false };
  try {
    const { data, error } = await supabase.rpc("reveal_scheduled_battle_question", {
      p_battle_id: battleId,
      p_question_index: questionIndex,
    });
    if (error || !data?.success) return { success: false };
    return {
      success: true,
      correctIndex: typeof data.correct_index === "number" ? data.correct_index : 0,
      explanation: data.explanation || "",
    };
  } catch {
    return { success: false };
  }
}

/**
 * Lightweight batched leaderboard snapshot (Top N + caller's exact rank + total count).
 */
export async function fetchScheduledBattleLeaderboard(
  battleId: string,
  limit = 50,
  offset = 0
): Promise<ScheduledBattleLeaderboardResult> {
  if (!isSupabaseConfigured()) {
    return { success: false, totalParticipants: 0, topPlayers: [], myEntry: null };
  }
  try {
    const guest = getOrCreateBattleGuestIdentity();
    const { data, error } = await supabase.rpc("get_scheduled_battle_leaderboard", {
      p_battle_id: battleId,
      p_limit: limit,
      p_offset: offset,
      p_guest_id: guest.guestId,
    });
    if (error || !data?.success) {
      return {
        success: false,
        totalParticipants: 0,
        topPlayers: [],
        myEntry: null,
        error: error?.message || data?.error,
      };
    }
    if (data.server_now_ms) {
      updateServerClockOffset(Number(data.server_now_ms));
    }
    const mapEntry = (p: any): LeaderboardEntry => ({
      id: String(p.id),
      name: String(p.name || "Player"),
      avatar: String(p.avatar || ""),
      isHost: false,
      isReady: true,
      isGuest: Boolean(p.isGuest),
      isLateJoin: Boolean(p.isLateJoin),
      rank: Number(p.rank || 1),
      score: Number(p.score || 0),
      streak: Number(p.streak || 0),
      bestStreak: Number(p.bestStreak || 0),
      correctCount: Number(p.correctCount || 0),
      wrongCount: Number(p.wrongCount || 0),
      answeredCount: Number(p.answeredCount || 0),
      totalTimeMs: Number(p.totalTimeMs || 0),
      joinedAtQuestionIdx: Number(p.joinedAtQuestionIdx || 0),
      avgResponseTimeMs:
        Number(p.answeredCount || 0) > 0
          ? Math.round(Number(p.totalTimeMs || 0) / Number(p.answeredCount))
          : 0,
    });
    return {
      success: true,
      totalParticipants: Number(data.total_participants || 0),
      topPlayers: Array.isArray(data.top_players) ? data.top_players.map(mapEntry) : [],
      myEntry: data.my_entry ? mapEntry(data.my_entry) : null,
      serverNowMs: data.server_now_ms ? Number(data.server_now_ms) : undefined,
    };
  } catch (err: any) {
    return {
      success: false,
      totalParticipants: 0,
      topPlayers: [],
      myEntry: null,
      error: err?.message || "Leaderboard fetch failed",
    };
  }
}

export async function fetchScheduledBattleAdminReport(
  battleId: string,
  limit = 500
): Promise<AdminBattleReportResult> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: "Supabase not configured" };
  }
  try {
    const { data, error } = await supabase.rpc("get_scheduled_battle_admin_report", {
      p_battle_id: battleId,
      p_limit: limit,
    });
    if (error || !data?.success) {
      return { success: false, error: error?.message || data?.error || "Failed to load report" };
    }
    return {
      success: true,
      summary: data.summary,
      participants: Array.isArray(data.participants) ? data.participants : [],
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Report error" };
  }
}

export async function distributeScheduledBattleRewards(battleId: string): Promise<{
  success: boolean;
  creditedCount?: number;
  totalCoins?: number;
  alreadyDistributed?: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: "Supabase not configured" };
  }
  try {
    const { data, error } = await supabase.rpc("distribute_scheduled_battle_rewards", {
      p_battle_id: battleId,
    });
    if (error || !data?.success) {
      return { success: false, error: error?.message || data?.error || "Reward distribution failed" };
    }
    return {
      success: true,
      creditedCount: Number(data.credited_count || 0),
      totalCoins: Number(data.total_coins || 0),
      alreadyDistributed: Boolean(data.already_distributed),
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Reward distribution error" };
  }
}

export function subscribeToScheduledBattles(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleVisibility = () => {
    if (document.visibilityState === "visible") onChange();
  };
  document.addEventListener("visibilitychange", handleVisibility);

  if (!isSupabaseConfigured()) {
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }

  let unsubscribed = false;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  const scheduleNextPoll = () => {
    if (unsubscribed) return;
    if (pollTimer) clearTimeout(pollTimer);
    // Lightweight jittered polling replaces raw scheduled_battles Realtime rows
    // so unmasked answer keys & admin PII are never broadcast over websockets.
    const delayMs = 20_000 + Math.floor(Math.random() * 5_000);
    pollTimer = setTimeout(() => {
      pollTimer = null;
      if (!unsubscribed && document.visibilityState === "visible") {
        onChange();
      }
      scheduleNextPoll();
    }, delayMs);
  };
  scheduleNextPoll();

  return () => {
    unsubscribed = true;
    document.removeEventListener("visibilitychange", handleVisibility);
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  };
}
