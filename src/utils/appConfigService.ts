/**
 * App Configuration & System Maintenance Service
 *
 * Manages global app configuration, maintenance mode, system broadcast alerts,
 * feature kill switches, and cloud sync.
 */

import { supabase } from '../lib/supabase';
import packageJson from '../../package.json';
import { validateVersionControl } from './versionUtils';

const CURRENT_PKG_VERSION: string = packageJson.version || '1.0.159';

export interface MaintenanceWindow {
  enabled: boolean;
  title: string;
  message: string;
  allowedEmails: string[];
  startTime?: string;
  estimatedEndTime?: string;
  allowAdminBypass: boolean;
  contactSupportUrl?: string;
}

export interface SystemBroadcast {
  id: string;
  enabled: boolean;
  type: 'info' | 'warning' | 'critical' | 'success';
  message: string;
  actionUrl?: string;
  actionText?: string;
  updatedAt: string;
}

export interface VersionControlConfig {
  latestVersion: string;
  minSupportedVersion: string;
  forceUpdate: boolean;
  downloadUrl: string;
  releaseNotes: string;
  title: string;
  message: string;
}

export interface InAppReviewConfig {
  enabled: boolean;
  minScorePercent: number;
  minTestsCompleted: number;
  snoozeDays: number;
  smartSentimentRouting: boolean;
}

export interface GlobalAppConfig {
  version: string;
  maintenance: MaintenanceWindow;
  broadcast: SystemBroadcast;
  features: {
    leaderboardEnabled: boolean;
    dailyStreakEnabled: boolean;
    liveBattleEnabled: boolean;
    omrScannerEnabled: boolean;
    doubtDeskEnabled: boolean;
    pyqVaultEnabled: boolean;
  };
  minSupportedVersion: string;
  forceUpdateUrl?: string;
  versionControl?: VersionControlConfig;
  centerVersions?: { android?: any; web?: any };
  reviewConfig?: InAppReviewConfig;
  killSwitches?: Record<string, boolean>;
  updatedAt: string;
  updatedBy: string;
}

const APP_CONFIG_STORAGE_KEY = 'disha_global_app_config_v1';

export const DEFAULT_APP_CONFIG: GlobalAppConfig = {
  version: CURRENT_PKG_VERSION,
  maintenance: {
    enabled: false,
    title: 'Platform Scheduled Maintenance',
    message: 'We are optimizing exam servers and question databases. Services will be restored shortly.',
    allowedEmails: ['jagdishpaliyaljat@gmail.com', 'admin@disha.app'],
    allowAdminBypass: true,
  },
  broadcast: {
    id: 'broadcast-welcome',
    enabled: false,
    type: 'info',
    message: 'Welcome to DishaPYQ!',
    updatedAt: new Date().toISOString(),
  },
  features: {
    leaderboardEnabled: true,
    dailyStreakEnabled: true,
    liveBattleEnabled: true,
    omrScannerEnabled: true,
    doubtDeskEnabled: true,
    pyqVaultEnabled: true,
  },
  minSupportedVersion: '1.0.0',
  versionControl: {
    latestVersion: CURRENT_PKG_VERSION,
    minSupportedVersion: '1.0.50',
    forceUpdate: false,
    downloadUrl: 'https://play.google.com/store/apps/details?id=com.rajexam.prep',
    releaseNotes: '• Full Length RPSC & RSMSSB Mock Test Simulation\n• Real-time State Merit Rank & Percentile\n• Detailed Hindi Solutions & AI Remedial Revision\n• Offline Bookmark & High Performance Engine',
    title: 'New Update Available on Play Store!',
    message: 'A newer, faster version of Disha PYQ is available with latest exam papers and speed optimizations.',
  },
  reviewConfig: {
    enabled: true,
    minScorePercent: 75,
    minTestsCompleted: 2,
    snoozeDays: 5,
    smartSentimentRouting: true,
  },
  updatedAt: new Date().toISOString(),
  updatedBy: 'System',
};

class AppConfigService {
  private static instance: AppConfigService;
  private config: GlobalAppConfig = DEFAULT_APP_CONFIG;
  private listeners: Set<(cfg: GlobalAppConfig) => void> = new Set();

  private constructor() {
    this.loadFromStorage();
  }

  public static getInstance(): AppConfigService {
    if (!AppConfigService.instance) {
      AppConfigService.instance = new AppConfigService();
    }
    return AppConfigService.instance;
  }

  private loadFromStorage() {
    if (typeof localStorage === 'undefined') return;
    try {
      const stored = localStorage.getItem(APP_CONFIG_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed === 'object') {
          this.config = {
            ...DEFAULT_APP_CONFIG,
            ...parsed,
            maintenance: {
              ...DEFAULT_APP_CONFIG.maintenance,
              ...(parsed.maintenance || {}),
            },
          };
        }
      }
    } catch (e) {
      console.warn('Failed to parse stored app config', e);
    }
  }

  public getConfig(): GlobalAppConfig {
    return { ...this.config };
  }

  private lastRawCenterKillSwitches: string | null = null;
  private cachedCenterKillSwitches: Record<string, boolean> | null = null;

  public isFeatureKillSwitched(key: string): boolean {
    if (this.config.killSwitches && typeof this.config.killSwitches[key] === 'boolean') {
      return Boolean(this.config.killSwitches[key]);
    }
    if (typeof localStorage !== 'undefined') {
      try {
        const rawCenter = localStorage.getItem('disha_app_config_center_live_v1');
        if (!rawCenter) {
          this.lastRawCenterKillSwitches = null;
          this.cachedCenterKillSwitches = null;
          return false;
        }
        if (rawCenter !== this.lastRawCenterKillSwitches) {
          const parsed = JSON.parse(rawCenter);
          this.cachedCenterKillSwitches =
            parsed && typeof parsed.killSwitches === 'object' && parsed.killSwitches
              ? parsed.killSwitches
              : null;
          this.lastRawCenterKillSwitches = rawCenter;
        }
        if (this.cachedCenterKillSwitches?.[key]) return true;
      } catch {
        this.lastRawCenterKillSwitches = null;
        this.cachedCenterKillSwitches = null;
      }
    }
    return false;
  }

  public isMaintenanceActive(userEmail?: string | null): boolean {
    if (!this.config.maintenance?.enabled) return false;

    // Check admin bypass
    if (this.config.maintenance.allowAdminBypass && userEmail) {
      const normalized = userEmail.toLowerCase().trim();
      const allowed = Array.isArray(this.config.maintenance.allowedEmails)
        ? this.config.maintenance.allowedEmails
        : [];
      const isAllowed = allowed.some(
        (email) => String(email || '').toLowerCase().trim() === normalized
      );
      if (isAllowed) return false;
    }

    return true;
  }

  public applySnapshotFromCenter(nextConfig: GlobalAppConfig): void {
    const merged = { ...this.config, ...nextConfig };
    const prevJson = JSON.stringify(this.config);
    const nextJson = JSON.stringify(merged);
    if (prevJson === nextJson) return;
    this.config = merged;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(APP_CONFIG_STORAGE_KEY, nextJson);
      } catch {}
    }
    this.notify();
  }

  private syncCenterVersionsFromVersionControl(cfg: GlobalAppConfig): GlobalAppConfig {
    if (!cfg.versionControl) return cfg;
    const vc = cfg.versionControl;
    const existingAndroid = cfg.centerVersions?.android || {};
    const existingWeb = cfg.centerVersions?.web || {};
    return {
      ...cfg,
      version: vc.latestVersion || cfg.version,
      minSupportedVersion: vc.minSupportedVersion || cfg.minSupportedVersion,
      centerVersions: {
        ...(cfg.centerVersions || {}),
        android: {
          ...existingAndroid,
          latestVersion: vc.latestVersion,
          minSupportedVersion: vc.minSupportedVersion,
          forceUpdate: vc.forceUpdate,
          downloadUrl: vc.downloadUrl,
          releaseNotes: vc.releaseNotes,
          updateTitle: vc.title,
          updateMessage: vc.message,
        },
        web: {
          ...existingWeb,
          latestVersion: vc.latestVersion,
          minSupportedVersion: vc.minSupportedVersion,
          forceUpdate: vc.forceUpdate,
          downloadUrl: existingWeb.downloadUrl || 'https://dishapyq.online',
          releaseNotes: vc.releaseNotes,
          updateTitle: vc.title,
          updateMessage: vc.message,
        },
      },
    };
  }

  public async updateConfigAsync(partial: Partial<GlobalAppConfig>, adminEmail: string = 'Super Admin'): Promise<{ ok: boolean; error?: string }> {
    const merged: GlobalAppConfig = {
      ...this.config,
      ...partial,
      updatedAt: new Date().toISOString(),
      updatedBy: adminEmail,
    };
    const vcWarning = validateVersionControl(merged.versionControl);
    if (vcWarning) {
      return { ok: false, error: vcWarning };
    }

    this.config = partial.versionControl ? this.syncCenterVersionsFromVersionControl(merged) : merged;

    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(APP_CONFIG_STORAGE_KEY, JSON.stringify(this.config));
      } catch (e) {
        console.warn('Failed to persist app config to localStorage', e);
      }
    }

    this.notify();
    return this.syncToCloud(this.config);
  }

  public updateConfig(partial: Partial<GlobalAppConfig>, adminEmail: string = 'Super Admin'): GlobalAppConfig {
    const merged: GlobalAppConfig = {
      ...this.config,
      ...partial,
      updatedAt: new Date().toISOString(),
      updatedBy: adminEmail,
    };
    this.config = partial.versionControl ? this.syncCenterVersionsFromVersionControl(merged) : merged;

    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(APP_CONFIG_STORAGE_KEY, JSON.stringify(this.config));
      } catch (e) {
        console.warn('Failed to persist app config to localStorage', e);
      }
    }

    this.notify();
    this.syncToCloud(this.config).catch(() => {});
    return this.config;
  }

  private lastCloudFetchTs = 0;
  private cloudFetchInFlight: Promise<GlobalAppConfig> | null = null;

  public async fetchFromCloud(options?: { force?: boolean }): Promise<GlobalAppConfig> {
    const force = Boolean(options?.force);
    const now = Date.now();
    if (!force && this.lastCloudFetchTs > 0 && now - this.lastCloudFetchTs < 15 * 60_000) {
      return this.config;
    }
    if (!force && this.cloudFetchInFlight) {
      return this.cloudFetchInFlight;
    }

    this.cloudFetchInFlight = (async (): Promise<GlobalAppConfig> => {
      try {
        let rows: any[] | null = null;
        let error: any = null;

        // 1. Try zero-egress Cloudflare R2 config.json first for non-forced reads
        if (!force) {
          try {
            const { getR2PublicConfig } = await import('./r2PublicConfig');
            const bundle = await getR2PublicConfig();
            const r2Settings = bundle?.appSettings;
            if (r2Settings && (r2Settings.app_global_configuration_live || r2Settings.users_app_control_v2)) {
              rows = [];
              if (r2Settings.app_global_configuration_live) {
                rows.push({ key: 'app_global_configuration_live', ...r2Settings.app_global_configuration_live });
              }
              if (r2Settings.users_app_control_v2) {
                rows.push({ key: 'users_app_control_v2', ...r2Settings.users_app_control_v2 });
              }
            }
          } catch {}
        }

        // 2. Fallback to Supabase if R2 didn't carry these keys or force=true
        if (!rows) {
          if (!supabase) return this.config;
          const res = await supabase
            .from('app_settings')
            .select('key, value, updated_at, updated_by')
            .in('key', ['app_global_configuration_live', 'users_app_control_v2']);
          rows = res.data as any[] | null;
          error = res.error;
        }

        if (!error && Array.isArray(rows) && rows.length > 0) {
          this.lastCloudFetchTs = Date.now();
          const liveRow = rows.find((r: any) => r.key === 'app_global_configuration_live');
          const controlRow = rows.find((r: any) => r.key === 'users_app_control_v2');

        const liveTs = liveRow?.updated_at ? Date.parse(liveRow.updated_at) : 0;
        const controlTs = controlRow?.updated_at ? Date.parse(controlRow.updated_at) : 0;
        const useControlOverlay = Boolean(
          controlRow?.value && (!liveRow?.value || controlTs >= liveTs)
        );

        let val: any = liveRow?.value ? { ...(liveRow.value as any) } : {};
        let effectiveUpdatedAt = liveRow?.updated_at;
        let effectiveUpdatedBy = liveRow?.updated_by;

        if (useControlOverlay) {
          const ctrl = controlRow!.value as any;
          const mapPlatform = (u: any, prev: any = {}) =>
            u
              ? {
                  ...prev,
                  latestVersion: u.latestVersion ?? prev.latestVersion,
                  minSupportedVersion: u.minSupportedVersion ?? prev.minSupportedVersion,
                  forceUpdate: Boolean(u.forceUpdate),
                  updateTitle: u.updateTitle ?? prev.updateTitle,
                  updateMessage: u.updateMessage ?? prev.updateMessage,
                  releaseNotes: u.releaseNotes ?? prev.releaseNotes,
                  downloadUrl: u.storeUrl ?? u.downloadUrl ?? prev.downloadUrl,
                }
              : prev;

          val = {
            ...val,
            maintenance: ctrl.status
              ? {
                  ...(val.maintenance || {}),
                  enabled: Boolean(ctrl.status.maintenanceMode),
                  title: ctrl.status.maintenanceTitle ?? val.maintenance?.title,
                  message: ctrl.status.maintenanceMessage ?? val.maintenance?.message,
                  estimatedEndTime: ctrl.status.estimatedEndTime ?? val.maintenance?.estimatedEndTime,
                  allowAdminBypass: ctrl.status.allowAdminBypass ?? val.maintenance?.allowAdminBypass,
                  allowedEmails: ctrl.status.bypassEmails ?? val.maintenance?.allowedEmails ?? val.maintenance?.whitelistedEmails,
                }
              : val.maintenance,
            announcement: ctrl.status
              ? {
                  ...(val.announcement || {}),
                  enabled: Boolean(ctrl.status.noticeStripEnabled),
                  type: ctrl.status.noticeStripType ?? val.announcement?.type,
                  message: ctrl.status.noticeStripText ?? val.announcement?.message,
                  actionTab: ctrl.status.noticeStripActionTab ?? val.announcement?.actionTab,
                }
              : val.announcement,
            killSwitches: ctrl.status
              ? {
                  ...(val.killSwitches || {}),
                  globalReadOnlyMode: Boolean(ctrl.status.readOnlyMode),
                }
              : val.killSwitches,
            versions: ctrl.updates
              ? {
                  ...(val.versions || {}),
                  android: mapPlatform(ctrl.updates.android, val.versions?.android),
                  web: mapPlatform(ctrl.updates.web, val.versions?.web),
                }
              : val.versions,
          };
          effectiveUpdatedAt = controlRow!.updated_at || effectiveUpdatedAt;
          effectiveUpdatedBy = controlRow!.updated_by || effectiveUpdatedBy;
        }

        if (Object.keys(val).length > 0) {
          const mapped: Partial<GlobalAppConfig> = {
            version: val.versions?.web?.latestVersion || val.versions?.android?.latestVersion || this.config.version,
            minSupportedVersion: val.versions?.android?.minSupportedVersion || this.config.minSupportedVersion,
            maintenance: val.maintenance ? { ...this.config.maintenance, ...val.maintenance } : this.config.maintenance,
            broadcast: val.announcement
              ? {
                  ...this.config.broadcast,
                  enabled: Boolean(val.announcement.enabled),
                  type: val.announcement.type || 'info',
                  message: val.announcement.message || '',
                  actionText: val.announcement.actionText,
                }
              : this.config.broadcast,
            versionControl: val.versions?.android
              ? {
                  latestVersion: val.versions.android.latestVersion || this.config.versionControl?.latestVersion || CURRENT_PKG_VERSION,
                  minSupportedVersion: val.versions.android.minSupportedVersion || '1.0.50',
                  forceUpdate: Boolean(val.versions.android.forceUpdate),
                  downloadUrl: val.versions.android.downloadUrl || 'https://play.google.com/store/apps/details?id=com.rajexam.prep',
                  releaseNotes: val.versions.android.releaseNotes || '',
                  title: val.versions.android.updateTitle || 'New Update Available!',
                  message: val.versions.android.updateMessage || '',
                }
              : this.config.versionControl,
            centerVersions: val.versions || this.config.centerVersions,
            killSwitches: val.killSwitches ? { ...(this.config.killSwitches || {}), ...val.killSwitches } : this.config.killSwitches,
            updatedAt: effectiveUpdatedAt || val.updatedAt || this.config.updatedAt,
            updatedBy: effectiveUpdatedBy || val.updatedBy || this.config.updatedBy,
          };
          const merged = { ...this.config, ...mapped };
          const prevJson = JSON.stringify(this.config);
          const nextJson = JSON.stringify(merged);
          if (prevJson !== nextJson) {
            this.config = merged;
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem(APP_CONFIG_STORAGE_KEY, nextJson);
            }
            this.notify();
          }
        }
      }
      } catch {
        // Fallback to local
      }
      return this.config;
    })().finally(() => {
      this.cloudFetchInFlight = null;
    });
    return this.cloudFetchInFlight;
  }

  private async syncToCloud(cfg: GlobalAppConfig): Promise<{ ok: boolean; error?: string }> {
    try {
      if (!supabase) return { ok: false, error: 'Supabase client unavailable' };
      const { data: existing, error: selectErr } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'app_global_configuration_live')
        .maybeSingle();
      if (selectErr) {
        console.warn('[AppConfig] Cloud read failed; aborting upsert to prevent overwrite:', selectErr.message);
        return { ok: false, error: selectErr.message };
      }
      const base = (existing?.value as Record<string, any>) || {};
      const merged = {
        ...base,
        maintenance: cfg.maintenance,
        announcement: {
          ...(base.announcement || {}),
          enabled: cfg.broadcast.enabled,
          type: cfg.broadcast.type,
          message: cfg.broadcast.message,
          actionText: cfg.broadcast.actionText,
        },
        killSwitches: {
          ...(base.killSwitches || {}),
          ...(cfg.killSwitches || {}),
        },
        versions: {
          ...(base.versions || {}),
          android: {
            ...(base.versions?.android || {}),
            ...(cfg.versionControl ? {
              latestVersion: cfg.versionControl.latestVersion,
              minSupportedVersion: cfg.versionControl.minSupportedVersion,
              forceUpdate: cfg.versionControl.forceUpdate,
              downloadUrl: cfg.versionControl.downloadUrl,
              releaseNotes: cfg.versionControl.releaseNotes,
              updateTitle: cfg.versionControl.title,
              updateMessage: cfg.versionControl.message,
            } : {}),
          },
          web: {
            ...(base.versions?.web || {}),
            ...(cfg.centerVersions?.web ? cfg.centerVersions.web : {}),
          },
        },
        updatedAt: cfg.updatedAt,
        updatedBy: cfg.updatedBy,
      };
      const { error } = await supabase.from('app_settings').upsert({
        key: 'app_global_configuration_live',
        value: merged,
        updated_at: new Date().toISOString(),
        updated_by: cfg.updatedBy || 'admin',
      }, { onConflict: 'key' });
      if (error) {
        console.warn('[AppConfig] Cloud upsert failed:', error.message);
        return { ok: false, error: error.message };
      }
      import('./r2PublishTrigger')
        .then(({ scheduleR2Publish }) => scheduleR2Publish({ configOnly: true }))
        .catch(() => {});
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: e?.message || 'Cloud sync failed' };
    }
  }

  public subscribe(listener: (cfg: GlobalAppConfig) => void): () => void {
    this.listeners.add(listener);
    listener(this.config);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    for (const listener of this.listeners) {
      try {
        listener(this.config);
      } catch (e) {
        console.error('Error in app config listener', e);
      }
    }
  }
}

export const appConfigService = AppConfigService.getInstance();
