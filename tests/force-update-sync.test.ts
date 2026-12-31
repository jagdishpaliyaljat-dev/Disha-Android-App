import { describe, it, expect, beforeEach, vi } from 'vitest';

const appSettingsStore: Record<string, { key: string; value: any; updated_at: string; updated_by: string }> = {};
const mockSendBroadcastNotification = vi.fn(async (_input: any) => ({
  success: true,
  id: 'bcast_test_1',
  pushStatus: 'sent',
}));

vi.mock('../src/utils/broadcastNotificationService', () => ({
  sendBroadcastNotification: (input: any) => mockSendBroadcastNotification(input),
}));

vi.mock('../src/utils/r2PublicConfig', () => ({
  getR2PublicConfig: vi.fn(async () => null),
}));

vi.mock('../src/lib/supabase', () => {
  const from = (table: string) => {
    if (table !== 'app_settings') {
      throw new Error(`Unexpected table: ${table}`);
    }
    return {
      select: () => ({
        eq: (_col: string, key: string) => ({
          maybeSingle: async () => ({
            data: appSettingsStore[key] ?? null,
            error: null,
          }),
        }),
        in: (_col: string, keys: string[]) =>
          Promise.resolve({
            data: keys.map((k) => appSettingsStore[k]).filter(Boolean),
            error: null,
          }),
      }),
      upsert: async (row: { key: string; value: any; updated_at?: string; updated_by?: string }) => {
        appSettingsStore[row.key] = {
          key: row.key,
          value: row.value,
          updated_at: row.updated_at || new Date().toISOString(),
          updated_by: row.updated_by || 'test',
        };
        return { error: null };
      },
    };
  };

  return {
    supabase: { from },
    isSupabaseConfigured: () => true,
  };
});

import {
  DEFAULT_USERS_APP_CONTROL,
  saveUsersAppControl,
} from '../src/services/admin/usersAppControlService';
import { appConfigService } from '../src/utils/appConfigService';
import { CURRENT_APP_VERSION, checkAppUpdateStatus } from '../src/utils/versionUtils';

describe('Force Update Sync: Admin UsersAppControl -> Student AppConfigService', () => {
  beforeEach(() => {
    Object.keys(appSettingsStore).forEach((k) => delete appSettingsStore[k]);
    mockSendBroadcastNotification.mockClear();
  });

  it('syncs force update & storeUrl from saveUsersAppControl into app_global_configuration_live', async () => {
    const nextConfig = {
      ...DEFAULT_USERS_APP_CONTROL,
      updates: {
        android: {
          ...DEFAULT_USERS_APP_CONTROL.updates.android,
          latestVersion: '9.9.9',
          minSupportedVersion: '1.0.50',
          forceUpdate: true,
          updateTitle: 'Urgent Update',
          updateMessage: 'Please update now to continue.',
          storeUrl: 'https://play.google.com/store/apps/details?id=com.rajexam.prep',
        },
        web: {
          ...DEFAULT_USERS_APP_CONTROL.updates.web,
          latestVersion: '9.9.9',
          minSupportedVersion: '1.0.50',
          forceUpdate: true,
          storeUrl: 'https://dishapyq.online',
        },
      },
    };

    const res = await saveUsersAppControl(nextConfig, 'admin@disha.app', 'Force update test');
    expect(res.success).toBe(true);

    const live = appSettingsStore['app_global_configuration_live'];
    expect(live).toBeDefined();
    expect(live.value.versions.android.forceUpdate).toBe(true);
    expect(live.value.versions.android.latestVersion).toBe('9.9.9');
    expect(live.value.versions.android.downloadUrl).toBe(
      'https://play.google.com/store/apps/details?id=com.rajexam.prep'
    );
    expect(live.value.versions.web.forceUpdate).toBe(true);
    expect(live.value.versions.web.downloadUrl).toBe('https://dishapyq.online');

    const fetched = await appConfigService.fetchFromCloud();
    const androidStatus = checkAppUpdateStatus(CURRENT_APP_VERSION, fetched, 'android', fetched.centerVersions);
    const webStatus = checkAppUpdateStatus(CURRENT_APP_VERSION, fetched, 'web', fetched.centerVersions);

    expect(androidStatus.status).toBe('FORCE_UPDATE_REQUIRED');
    expect(androidStatus.isHardLock).toBe(true);
    expect(webStatus.status).toBe('FORCE_UPDATE_REQUIRED');
    expect(webStatus.isHardLock).toBe(true);
  });

  it('reads users_app_control_v2 as fallback when app_global_configuration_live is stale or missing', async () => {
    appSettingsStore['app_global_configuration_live'] = {
      key: 'app_global_configuration_live',
      value: {
        versions: {
          android: { latestVersion: '1.0.0', minSupportedVersion: '1.0.0', forceUpdate: false },
          web: { latestVersion: '1.0.0', minSupportedVersion: '1.0.0', forceUpdate: false },
        },
      },
      updated_at: '2026-12-01T00:00:00.000Z',
      updated_by: 'old-admin',
    };

    appSettingsStore['users_app_control_v2'] = {
      key: 'users_app_control_v2',
      value: {
        ...DEFAULT_USERS_APP_CONTROL,
        updates: {
          android: {
            ...DEFAULT_USERS_APP_CONTROL.updates.android,
            latestVersion: '9.9.9',
            forceUpdate: true,
          },
          web: {
            ...DEFAULT_USERS_APP_CONTROL.updates.web,
            latestVersion: '9.9.9',
            forceUpdate: true,
          },
        },
      },
      updated_at: '2026-12-18T10:00:00.000Z',
      updated_by: 'admin@disha.app',
    };

    const fetched = await appConfigService.fetchFromCloud({ force: true });
    const check = checkAppUpdateStatus(CURRENT_APP_VERSION, fetched, 'android', fetched.centerVersions);

    expect(check.status).toBe('FORCE_UPDATE_REQUIRED');
    expect(check.isHardLock).toBe(true);
    expect(check.latestVersion).toBe('9.9.9');
  });

  it('sends update push alert with open_link actionUrl pointing to Play Store when actionUrl is provided', async () => {
    const playUrl = 'https://play.google.com/store/apps/details?id=com.rajexam.prep';
    const nextConfig = {
      ...DEFAULT_USERS_APP_CONTROL,
      updates: {
        ...DEFAULT_USERS_APP_CONTROL.updates,
        android: {
          ...DEFAULT_USERS_APP_CONTROL.updates.android,
          latestVersion: CURRENT_APP_VERSION,
          minSupportedVersion: '1.0.50',
          forceUpdate: true,
          storeUrl: playUrl,
        },
      },
    };

    const res = await saveUsersAppControl(nextConfig, 'admin@disha.app', 'Force update Android', {
      enabled: true,
      title: `जरूरी अपडेट: Disha PYQ v${CURRENT_APP_VERSION} लाइव!`,
      message: 'कृपया Play Store से अपडेट करें।',
      actionUrl: playUrl,
    });

    expect(res.success).toBe(true);
    expect(res.pushStatus).toBe('sent');
    expect(mockSendBroadcastNotification).toHaveBeenCalledTimes(1);
    expect(mockSendBroadcastNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        category: 'update',
        priority: 'high',
        targetExam: 'all',
        actionType: 'open_link',
        actionUrl: playUrl,
        actionPayload: undefined,
      })
    );
  });

  it('keeps open_tab home action when notifyOptions has no actionUrl', async () => {
    const res = await saveUsersAppControl(
      DEFAULT_USERS_APP_CONTROL,
      'admin@disha.app',
      'Status alert',
      {
        enabled: true,
        title: 'App Notice',
        message: 'Check latest update.',
      }
    );

    expect(res.success).toBe(true);
    expect(mockSendBroadcastNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        actionType: 'open_tab',
        actionUrl: undefined,
        actionPayload: { tab: 'home' },
      })
    );
  });

  it('hard-locks only older Android versions when forceUpdate is enabled for CURRENT_APP_VERSION', async () => {
    const nextConfig = {
      ...DEFAULT_USERS_APP_CONTROL,
      updates: {
        ...DEFAULT_USERS_APP_CONTROL.updates,
        android: {
          ...DEFAULT_USERS_APP_CONTROL.updates.android,
          latestVersion: CURRENT_APP_VERSION,
          minSupportedVersion: '1.0.50',
          forceUpdate: true,
        },
      },
    };

    await saveUsersAppControl(nextConfig, 'admin@disha.app', 'Force latest Android');
    const fetched = await appConfigService.fetchFromCloud({ force: true });

    const older = checkAppUpdateStatus('1.0.187', fetched, 'android', fetched.centerVersions);
    const current = checkAppUpdateStatus(CURRENT_APP_VERSION, fetched, 'android', fetched.centerVersions);

    expect(older.status).toBe('FORCE_UPDATE_REQUIRED');
    expect(older.isHardLock).toBe(true);
    expect(current.status).toBe('UP_TO_DATE');
    expect(current.isHardLock).toBe(false);
  });
});
