// @vitest-environment jsdom
import { describe, test, expect, beforeEach } from 'vitest';
import {
  BROADCAST_MAX_AGE_DAYS,
  LOCAL_NOTIFICATION_MAX_AGE_DAYS,
  clearNotificationsStorage,
  isNotificationExpired,
  loadNotifications,
  saveNotifications,
} from '../src/utils/notificationsStorage';
import {
  mergeBroadcastsIntoUserNotifications,
  type BroadcastNotification,
} from '../src/utils/broadcastNotificationService';
import type { AppNotification } from '../src/types';

const DAY_MS = 86_400_000;

function makeBroadcast(id: string, ageDays: number, isActive = true): BroadcastNotification {
  return {
    id,
    title: `Broadcast ${id}`,
    hindiTitle: `ब्रॉडकास्ट ${id}`,
    message: 'Fresh update',
    hindiMessage: 'ताज़ा अपडेट',
    category: 'exam',
    priority: 'normal',
    targetExam: 'all',
    actionType: 'none',
    createdAt: new Date(Date.now() - ageDays * DAY_MS).toISOString(),
    isActive,
  };
}

function makeAppNotif(id: string, ageDays: number): AppNotification {
  return {
    id,
    title: `Notif ${id}`,
    hindiTitle: `सूचना ${id}`,
    message: 'Body',
    hindiMessage: 'संदेश',
    category: 'study',
    priority: 'normal',
    timestamp: new Date(Date.now() - ageDays * DAY_MS).toISOString(),
    read: false,
  };
}

describe('Old notifications retention & deactivated broadcast cleanup', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('isNotificationExpired expires broadcasts after 7d and others after 14d', () => {
    expect(isNotificationExpired(makeAppNotif('bcast_old', BROADCAST_MAX_AGE_DAYS + 1))).toBe(true);
    expect(isNotificationExpired(makeAppNotif('bcast_fresh', BROADCAST_MAX_AGE_DAYS - 1))).toBe(false);
    expect(isNotificationExpired(makeAppNotif('direct_old', LOCAL_NOTIFICATION_MAX_AGE_DAYS + 1))).toBe(true);
    expect(isNotificationExpired(makeAppNotif('direct_fresh', LOCAL_NOTIFICATION_MAX_AGE_DAYS - 1))).toBe(false);
  });

  test('loadNotifications prunes expired items and sorts newest-first', () => {
    const older = makeAppNotif('direct_2', 5);
    const newer = makeAppNotif('direct_1', 1);
    const expiredBcast = makeAppNotif('bcast_expired', 10);
    const expiredDirect = makeAppNotif('direct_expired', 20);
    saveNotifications([older, expiredBcast, expiredDirect, newer]);

    const loaded = loadNotifications();
    expect(loaded.map((n) => n.id)).toEqual(['direct_1', 'direct_2']);
  });

  test('mergeBroadcastsIntoUserNotifications drops expired broadcasts and prunes deactivated ones when pruneInactive=true', () => {
    const current = [
      makeAppNotif('bcast_deleted_on_server', 1),
      makeAppNotif('bcast_still_active', 2),
      makeAppNotif('bcast_too_old', 9),
      makeAppNotif('direct_keep', 3),
    ];

    const cloud = [
      makeBroadcast('bcast_still_active', 2, true),
      makeBroadcast('bcast_new', 0.2, true),
      makeBroadcast('bcast_old_from_cloud', 10, true),
    ];

    const res = mergeBroadcastsIntoUserNotifications(
      current,
      cloud,
      'all',
      undefined,
      { pruneInactive: true }
    );

    expect(res.changed).toBe(true);
    expect(res.updatedNotifications.map((n) => n.id)).toEqual([
      'bcast_new',
      'bcast_still_active',
      'direct_keep',
    ]);
  });

  test('pruneInactive=true removes all local broadcasts when server returns empty array', () => {
    const current = [makeAppNotif('bcast_removed', 1), makeAppNotif('direct_keep', 1)];
    const res = mergeBroadcastsIntoUserNotifications(current, [], 'all', undefined, { pruneInactive: true });
    expect(res.changed).toBe(true);
    expect(res.newCount).toBe(0);
    expect(res.updatedNotifications.map((n) => n.id)).toEqual(['direct_keep']);
  });

  test('clearNotificationsStorage also clears broadcast cache and seen keys', () => {
    localStorage.setItem('rajprep_notifications_v1', '[]');
    localStorage.setItem('disha2020_seen_broadcast_ids_v1', '["bcast_1"]');
    localStorage.setItem('disha2020_admin_broadcasts_v2', '[]');
    clearNotificationsStorage();
    expect(localStorage.getItem('rajprep_notifications_v1')).toBeNull();
    expect(localStorage.getItem('disha2020_seen_broadcast_ids_v1')).toBeNull();
    expect(localStorage.getItem('disha2020_admin_broadcasts_v2')).toBeNull();
  });
});
