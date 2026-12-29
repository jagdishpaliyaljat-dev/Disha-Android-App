/**
 * Leaderboard Management Service
 *
 * Provides capabilities for viewing, filtering, recalculating,
 * penalizing/banning cheaters, seeding, and resetting weekly & all-time leaderboards.
 */

import { supabase, isSupabaseConfigured } from '../lib/supabase';

export interface LeaderboardUserEntry {
  userId: string;
  userName: string;
  userPhoto?: string;
  email?: string;
  weekId: string;
  totalAttempted: number;
  totalCorrect: number;
  averageAccuracy: number;
  totalPoints: number;
  streakDays: number;
  isBanned?: boolean;
  updatedAt: string;
}

export interface LeaderboardStats {
  totalParticipants: number;
  activeThisWeek: number;
  averagePoints: number;
  highestPoints: number;
  bannedUsersCount: number;
}

const BANNED_USERS_KEY = 'disha_leaderboard_banned_users_v1';

export class LeaderboardManagerService {
  public static getStartOfWeekId(date: Date = new Date()): string {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    // Audit P1-7 follow-up: format in LOCAL time. toISOString() is UTC, so
    // before 05:30 IST on Mondays it returned Sunday's date (wrong week).
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  }

  private static weeklyWriteDenied = false;
  private static readonly WEEKLY_WRITE_DENIED_PREFIX = 'disha_lb_write_denied_';
  private static readonly WEEKLY_WRITE_DENIED_TTL_MS = 24 * 60 * 60 * 1000;

  /**
   * Upserts the signed-in user's OWN weekly row into `leaderboard_entries`.
   * Note: hardened RLS (20261208) restricts direct writes to admins to prevent
   * client-side score tampering. If a 403/RLS error is returned, latch the flag
   * for 24h in localStorage so reloads do not keep spamming failing POST requests.
   */
  public static async upsertOwnWeeklyEntry(entry: LeaderboardUserEntry): Promise<boolean> {
    if (!isSupabaseConfigured()) return false;
    if (this.weeklyWriteDenied) return false;
    if (!entry?.userId || entry.userId.startsWith('guest') || entry.userId.startsWith('seed-user-')) return false;
    try {
      const { isUserAdmin, loadUserProfile } = await import('./userProfileStorage');
      if (!isUserAdmin(loadUserProfile())) return false;
    } catch {
      return false;
    }
    const deniedKey = `${this.WEEKLY_WRITE_DENIED_PREFIX}${entry.userId}`;
    if (typeof localStorage !== 'undefined') {
      try {
        const deniedTs = Number(localStorage.getItem(deniedKey) || 0);
        if (Number.isFinite(deniedTs) && deniedTs > 0 && Date.now() - deniedTs < this.WEEKLY_WRITE_DENIED_TTL_MS) {
          this.weeklyWriteDenied = true;
          return false;
        }
      } catch {}
    }
    try {
      const { error } = await supabase.from('leaderboard_entries').upsert(
        {
          user_id: entry.userId,
          user_name: entry.userName || 'Student',
          user_photo: entry.userPhoto || null,
          email: entry.email || null,
          week_id: entry.weekId || this.getStartOfWeekId(),
          total_attempted: Math.max(0, Math.floor(Number(entry.totalAttempted) || 0)),
          total_correct: Math.max(0, Math.floor(Number(entry.totalCorrect) || 0)),
          average_accuracy: Math.min(100, Math.max(0, Number(entry.averageAccuracy) || 0)),
          total_points: Math.max(0, Math.floor(Number(entry.totalPoints) || 0)),
          streak_days: Math.max(0, Math.floor(Number(entry.streakDays) || 0)),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,week_id' }
      );
      if (error) {
        const msg = String(error.message || '');
        if (error.code === '42501' || /row-level security|permission denied|403/i.test(msg)) {
          this.weeklyWriteDenied = true;
          if (typeof localStorage !== 'undefined') {
            try { localStorage.setItem(deniedKey, String(Date.now())); } catch {}
          }
          return false;
        }
        console.warn('[Leaderboard] weekly upsert failed:', msg);
        return false;
      }
      return true;
    } catch (err) {
      console.warn('[Leaderboard] weekly upsert failed:', err);
      return false;
    }
  }

  public static getBannedUserIds(): Set<string> {
    if (typeof localStorage === 'undefined') return new Set();
    try {
      const stored = localStorage.getItem(BANNED_USERS_KEY);
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  }

  public static setBannedUser(userId: string, ban: boolean): void {
    const banned = this.getBannedUserIds();
    if (ban) {
      banned.add(userId);
    } else {
      banned.delete(userId);
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(BANNED_USERS_KEY, JSON.stringify(Array.from(banned)));
    }
  }

  public static getWeeklyLeaderboard(weekId?: string): LeaderboardUserEntry[] {
    const targetWeek = weekId || this.getStartOfWeekId();
    const banned = this.getBannedUserIds();

    let entries: LeaderboardUserEntry[] = [];
    if (typeof localStorage !== 'undefined') {
      const localKey = `disha2020_weekly_lb_${targetWeek}`;
      const raw = localStorage.getItem(localKey);
      if (raw) {
        try {
          entries = JSON.parse(raw);
        } catch {
          entries = [];
        }
      }
    }

    return entries
      .filter((entry) => !entry?.userId?.startsWith('seed-user-'))
      .map((entry) => ({
        ...entry,
        isBanned: banned.has(entry.userId),
      }));
  }

  public static saveWeeklyLeaderboard(entries: LeaderboardUserEntry[], weekId?: string): void {
    const targetWeek = weekId || this.getStartOfWeekId();
    if (typeof localStorage !== 'undefined') {
      const localKey = `disha2020_weekly_lb_${targetWeek}`;
      localStorage.setItem(localKey, JSON.stringify(entries));
    }
  }

  private static sortEntries(entries: LeaderboardUserEntry[]): LeaderboardUserEntry[] {
    return [...entries].sort(
      (a, b) =>
        (b.totalPoints || 0) - (a.totalPoints || 0) ||
        (b.averageAccuracy || 0) - (a.averageAccuracy || 0) ||
        (b.totalAttempted || 0) - (a.totalAttempted || 0)
    );
  }

  public static getOwnLocalWeeklyStats(userId?: string | null, weekId?: string): LeaderboardUserEntry | null {
    if (!userId || userId.startsWith('guest') || userId.startsWith('seed-user-')) return null;
    if (typeof localStorage === 'undefined') return null;
    const targetWeek = weekId || this.getStartOfWeekId();
    const statsId = `${userId}_${targetWeek}`;
    try {
      const raw =
        localStorage.getItem(`disha2020_weekly_stats_${statsId}`) ||
        localStorage.getItem(`quizpro_weekly_stats_${statsId}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const totalAttempted = Math.max(0, Math.floor(Number(parsed.totalAttempted) || 0));
      const totalCorrect = Math.max(0, Math.floor(Number(parsed.totalCorrect) || 0));
      const totalPoints = Math.max(0, Math.floor(Number(parsed.totalPoints) || 0));
      if (totalAttempted <= 0 && totalPoints <= 0) return null;
      const averageAccuracy =
        totalAttempted > 0
          ? Math.min(100, Math.max(0, Math.round((totalCorrect / totalAttempted) * 100)))
          : 0;
      return {
        userId,
        userName: parsed.userName || 'Aspirant',
        userPhoto: parsed.userPhoto || undefined,
        weekId: targetWeek,
        totalAttempted,
        totalCorrect,
        averageAccuracy,
        totalPoints,
        streakDays: Math.max(0, Math.floor(Number(parsed.streakDays) || 0)),
        isBanned: this.getBannedUserIds().has(userId),
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    } catch {
      return null;
    }
  }

  public static async fetchWeeklyLeaderboardAsync(weekId?: string): Promise<LeaderboardUserEntry[]> {
    const targetWeek = weekId || this.getStartOfWeekId();
    if (!isSupabaseConfigured()) {
      return this.getWeeklyLeaderboard(targetWeek);
    }

    try {
      // 1) Preferred path: tamper-proof, non-PII SECURITY DEFINER RPC
      //    (computes real weekly stats across quiz_attempts, attempts,
      //     live_test_submissions, and leaderboard_entries, while filtering bans).
      if (typeof supabase.rpc === 'function') {
        const rpcRes = await supabase.rpc('get_weekly_leaderboard', {
          p_week_id: targetWeek,
          p_limit: 200,
        });

        if (!rpcRes.error && Array.isArray(rpcRes.data)) {
          const mapped: LeaderboardUserEntry[] = rpcRes.data
            .filter((row: any) => row?.user_id && !String(row.user_id).startsWith('seed-user-'))
            .map((row: any) => ({
              userId: row.user_id,
              userName: row.user_name || 'Aspirant',
              userPhoto: row.user_photo || undefined,
              weekId: row.week_id || targetWeek,
              totalAttempted: Number(row.total_attempted || 0),
              totalCorrect: Number(row.total_correct || 0),
              averageAccuracy: Number(row.average_accuracy || 0),
              totalPoints: Number(row.total_points || 0),
              streakDays: Number(row.streak_days || 0),
              isBanned: Boolean(row.is_banned),
              updatedAt: row.updated_at || new Date().toISOString(),
            }));

          const sorted = this.sortEntries(mapped);
          this.saveWeeklyLeaderboard(sorted, targetWeek);
          return sorted;
        }

        if (rpcRes.error) {
          const code = String((rpcRes.error as any).code || '');
          const msg = String(rpcRes.error.message || '');
          const isMissingRpc =
            code === '42883' ||
            code === 'PGRST202' ||
            /could not find the function|does not exist/i.test(msg);
          if (!isMissingRpc) {
            throw rpcRes.error;
          }
        }
      }

      // 2) Graceful fallback if migration 20261229 is not yet applied in Supabase.
      //    Select ONLY non-PII columns (never email).
      const [entriesRes, bansRes] = await Promise.all([
        supabase
          .from('leaderboard_entries')
          .select('user_id, user_name, user_photo, week_id, total_attempted, total_correct, average_accuracy, total_points, streak_days, updated_at')
          .eq('week_id', targetWeek)
          .order('total_points', { ascending: false })
          .limit(200),
        supabase.from('leaderboard_bans').select('user_id'),
      ]);

      if (entriesRes.error) throw entriesRes.error;

      const bannedSet = new Set<string>(
        (bansRes.data || []).map((b: any) => b.user_id).filter(Boolean)
      );
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(BANNED_USERS_KEY, JSON.stringify(Array.from(bannedSet)));
      }

      const mapped: LeaderboardUserEntry[] = (entriesRes.data || [])
        .filter((row: any) => row?.user_id && !String(row.user_id).startsWith('seed-user-'))
        .map((row: any) => ({
          userId: row.user_id,
          userName: row.user_name || 'Aspirant',
          userPhoto: row.user_photo || undefined,
          weekId: row.week_id || targetWeek,
          totalAttempted: Number(row.total_attempted || 0),
          totalCorrect: Number(row.total_correct || 0),
          averageAccuracy: Number(row.average_accuracy || 0),
          totalPoints: Number(row.total_points || 0),
          streakDays: Number(row.streak_days || 0),
          isBanned: bannedSet.has(row.user_id),
          updatedAt: row.updated_at || new Date().toISOString(),
        }));

      const sorted = this.sortEntries(mapped);
      this.saveWeeklyLeaderboard(sorted, targetWeek);
      return sorted;
    } catch (err) {
      console.warn('[Leaderboard] Supabase fetch fallback to local:', err);
      return this.sortEntries(this.getWeeklyLeaderboard(targetWeek));
    }
  }

  public static async setBannedUserAsync(userId: string, ban: boolean): Promise<void> {
    this.setBannedUser(userId, ban);
    if (!isSupabaseConfigured()) return;

    if (ban) {
      const { error } = await supabase
        .from('leaderboard_bans')
        .upsert({ user_id: userId }, { onConflict: 'user_id' });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase
        .from('leaderboard_bans')
        .delete()
        .eq('user_id', userId);
      if (error) throw new Error(error.message);
    }
  }

  public static async resetWeeklyLeaderboardAsync(weekId?: string): Promise<void> {
    const targetWeek = weekId || this.getStartOfWeekId();
    this.saveWeeklyLeaderboard([], targetWeek);
    if (!isSupabaseConfigured()) return;

    const { error } = await supabase
      .from('leaderboard_entries')
      .delete()
      .eq('week_id', targetWeek);
    if (error) throw new Error(error.message);
  }

  public static computeStats(entries: LeaderboardUserEntry[]): LeaderboardStats {
    const active = entries.filter((e) => !e.isBanned);
    const totalPoints = active.reduce((acc, curr) => acc + (curr.totalPoints || 0), 0);
    const highestPoints = active.length > 0 ? Math.max(...active.map((e) => e.totalPoints || 0)) : 0;
    const avg = active.length > 0 ? Math.round(totalPoints / active.length) : 0;

    return {
      totalParticipants: entries.length,
      activeThisWeek: active.length,
      averagePoints: avg,
      highestPoints,
      bannedUsersCount: entries.filter((e) => e.isBanned).length,
    };
  }

  public static seedDummyLeaderboard(_weekId?: string): LeaderboardUserEntry[] {
    return [];
  }
}
