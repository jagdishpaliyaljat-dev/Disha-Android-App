// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { appConfigService, DEFAULT_APP_CONFIG } from '../src/utils/appConfigService';
import { LeaderboardManagerService } from '../src/utils/leaderboardManagerService';

describe('AppConfigService & Maintenance Mode', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('correctly reports maintenance active when enabled for regular users', () => {
    appConfigService.updateConfig({
      maintenance: {
        ...DEFAULT_APP_CONFIG.maintenance,
        enabled: true,
        allowedEmails: ['admin@disha.app'],
        allowAdminBypass: true,
      },
    });

    // Regular student is blocked
    expect(appConfigService.isMaintenanceActive('student@example.com')).toBe(true);

    // Whitelisted admin bypasses maintenance
    expect(appConfigService.isMaintenanceActive('admin@disha.app')).toBe(false);
  });

  it('allows access when maintenance is disabled', () => {
    appConfigService.updateConfig({
      maintenance: {
        ...DEFAULT_APP_CONFIG.maintenance,
        enabled: false,
      },
    });

    expect(appConfigService.isMaintenanceActive('student@example.com')).toBe(false);
  });
});

describe('LeaderboardManagerService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('generates consistent Monday start-of-week IDs', () => {
    const mondayId = LeaderboardManagerService.getStartOfWeekId(new Date('2026-11-24T12:00:00Z'));
    expect(mondayId).toBe('2026-11-23');
  });

  it('computes leaderboard stats accurately without dummy seed data', () => {
    // Clean-slate policy: seedDummyLeaderboard returns empty array
    expect(LeaderboardManagerService.seedDummyLeaderboard('2026-11-23')).toEqual([]);

    const realEntries = [
      {
        userId: 'u-1',
        userName: 'Student One',
        weekId: '2026-11-23',
        totalAttempted: 50,
        totalCorrect: 45,
        averageAccuracy: 90,
        totalPoints: 200,
        streakDays: 5,
        isBanned: false,
        updatedAt: new Date().toISOString(),
      },
      {
        userId: 'u-2',
        userName: 'Student Two',
        weekId: '2026-11-23',
        totalAttempted: 40,
        totalCorrect: 30,
        averageAccuracy: 75,
        totalPoints: 120,
        streakDays: 2,
        isBanned: false,
        updatedAt: new Date().toISOString(),
      },
    ];
    LeaderboardManagerService.saveWeeklyLeaderboard(realEntries, '2026-11-23');
    const loaded = LeaderboardManagerService.getWeeklyLeaderboard('2026-11-23');
    expect(loaded.length).toBe(2);

    const stats = LeaderboardManagerService.computeStats(loaded);
    expect(stats.totalParticipants).toBe(2);
    expect(stats.highestPoints).toBe(200);
    expect(stats.averagePoints).toBe(160);
  });

  it('moderates cheaters by banning and unbanning users', () => {
    LeaderboardManagerService.setBannedUser('cheater-123', true);
    let banned = LeaderboardManagerService.getBannedUserIds();
    expect(banned.has('cheater-123')).toBe(true);

    LeaderboardManagerService.setBannedUser('cheater-123', false);
    banned = LeaderboardManagerService.getBannedUserIds();
    expect(banned.has('cheater-123')).toBe(false);
  });
});
