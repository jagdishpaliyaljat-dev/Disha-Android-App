import { describe, it, expect, beforeEach, vi } from 'vitest';

const appSettingsStore: Record<string, { key: string; value: any; updated_at: string; updated_by: string }> = {};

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

vi.mock('../src/utils/r2PublicConfig', () => ({
  getR2PublicConfig: vi.fn(async () => null),
  getR2PublicSetting: vi.fn(async () => null),
}));

import {
  DEFAULT_USERS_APP_CONTROL,
  saveUsersAppControl,
} from '../src/services/admin/usersAppControlService';
import { appConfigService } from '../src/utils/appConfigService';
import { CURRENT_APP_VERSION, checkAppUpdateStatus } from '../src/utils/versionUtils';

describe('Force Update Sync: Admin UsersAppControl -> Student AppConfigService', () => {
  beforeEach(() => {
    Object.keys(appSettingsStore).forEach((k) => delete appSettingsStore[k]);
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

    const fetched = await appConfigService.fetchFromCloud({ force: true });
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
});
