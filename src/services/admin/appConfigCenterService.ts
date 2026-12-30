/**
 * DISHA PYQ — App Configuration Center Service
 * Unified database-backed Global Config, Feature Control Manager, Home Screen Manager,
 * Android/Web Version Manager, Versioned Draft/Publish/Rollback, and Kill Switches.
 */

import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import {
  AppConfigurationPayload,
  AppConfigurationVersionRecord,
  FeatureControlItem,
  EmergencyKillSwitches,
} from '../../types/appConfigCenter';
import { StudentEntitlementOverride } from '../../types/studentCrm';
import { UserProfile } from '../../types';
import { canAccess, fetchFeatureRulesFromCloud, saveFeatureRuleToCloud } from '../payment/featureAccessService';
import { appConfigService } from '../../utils/appConfigService';
import { CURRENT_APP_VERSION, validateVersionControl } from '../../utils/versionUtils';

const isTestEnv = () =>
  typeof process !== 'undefined' && Boolean(process.env.VITEST || process.env.NODE_ENV === 'test');

const KEY_LIVE_CONFIG = 'disha_app_config_center_live_v1';
const KEY_DRAFT_CONFIG = 'disha_app_config_center_draft_v1';
const KEY_VERSIONS_CACHE = 'disha_app_config_versions_v1';
const KEY_FEATURE_CACHE = 'disha_feature_control_ext_v1';

let inMemoryLiveConfig: AppConfigurationPayload | null = null;
let hasFetchedLiveFromCloud = false;
let inMemoryDraftConfig: AppConfigurationPayload | null = null;
let inMemoryVersions: AppConfigurationVersionRecord[] = [];
let inMemoryFeatures: FeatureControlItem[] = [];

function safeGetStorage(key: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, val: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, val);
  } catch {}
}

export const DEFAULT_APP_CONFIGURATION: AppConfigurationPayload = {
  versionNumber: 1,
  cacheVersion: 'cfg_v1_default',
  branding: {
    appName: 'Disha PYQ',
    appTagline: 'Rajasthan Competitive Exams PYQ & Mock Engine',
    logoUrl: '',
    bannerFallbackUrl: '',
    supportEmail: 'support@dishapyq.online',
    supportPhone: '',
    whatsappUrl: '',
    privacyPolicyUrl: 'https://dishapyq.online/privacy-policy',
    termsUrl: 'https://dishapyq.online/terms-of-service',
    defaultLanguage: 'hi',
    defaultTheme: 'system',
  },
  announcement: {
    enabled: false,
    type: 'info',
    title: 'Platform Notice',
    message: '',
    actionText: '',
    actionTab: 'home',
  },
  maintenance: {
    enabled: false,
    title: 'Platform Scheduled Maintenance',
    message: 'We are upgrading exam servers and PYQ banks. Services will resume shortly.',
    allowAdminBypass: true,
    allowedEmails: ['jagdishpaliyaljat@gmail.com', 'zdpaliyal@gmail.com'],
    estimatedEndTime: null,
    contactSupportUrl: '',
  },
  homeScreen: {
    featuredExams: ['RPSC RAS', 'CET', 'REET', 'Patwar', 'Police SI'],
    sections: [
      { id: 'announcement_bar', label: 'Global Announcement Bar', enabled: true, order: 1 },
      { id: 'hero_banners', label: 'Promotional Banners Carousel', enabled: true, order: 2 },
      { id: 'vip_strip', label: 'VIP Pass Promotional Strip', enabled: true, order: 3 },
      { id: 'prep_overview', label: 'Preparation Overview & Quick 2x2 Matrix', enabled: true, order: 4 },
      { id: 'smart_lab', label: 'Smart Practice & Exam Tools', enabled: true, order: 5 },
      { id: 'featured_exams', label: 'Featured Competitive Exams Strip', enabled: true, order: 6 },
    ],
    quickActions: [
      { id: 'live_tests', label: 'Live Tests', enabled: true, order: 1 },
      { id: 'pyq_vault', label: 'PYQ Vault', enabled: true, order: 2 },
      { id: 'custom_test', label: 'Custom Test', enabled: true, order: 3 },
      { id: 'mistake_bank', label: 'Mistake Bank', enabled: true, order: 4 },
    ],
  },
  versions: {
    android: {
      minSupportedVersion: '1.0.50',
      latestVersion: CURRENT_APP_VERSION,
      forceUpdate: false,
      updateTitle: 'New Disha PYQ Android Update Available',
      updateMessage: 'Update for faster PYQ search, Hindi voice improvements, and test stability.',
      releaseNotes: 'Performance & offline stability optimizations',
      downloadUrl: 'https://play.google.com/store/apps/details?id=com.rajexam.prep',
    },
    web: {
      minSupportedVersion: '1.0.50',
      latestVersion: CURRENT_APP_VERSION,
      forceUpdate: false,
      updateTitle: 'New Web Release Available',
      updateMessage: 'Refresh the app to load the latest exam updates.',
      releaseNotes: 'PWA & desktop responsive enhancements',
      downloadUrl: 'https://dishapyq.online',
    },
  },
  killSwitches: {
    globalReadOnlyMode: false,
    disablePayments: false,
    disableAllAds: false,
    disableAITutor: false,
    disableLiveBattles: false,
  },
};

export function validateSafeHttpOrEmpty(url?: string | null): boolean {
  if (!url || !url.trim()) return true;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateSemverString(ver: string): boolean {
  return /^v?\d+\.\d+\.\d+$/.test((ver || '').trim());
}

export function validateAppConfiguration(cfg: AppConfigurationPayload): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!cfg.branding?.appName?.trim()) errors.push('App Name cannot be empty.');
  if (!validateSafeHttpOrEmpty(cfg.branding?.privacyPolicyUrl)) errors.push('Privacy Policy URL must use http:// or https://.');
  if (!validateSafeHttpOrEmpty(cfg.branding?.termsUrl)) errors.push('Terms URL must use http:// or https://.');
  if (!validateSafeHttpOrEmpty(cfg.branding?.logoUrl)) errors.push('Logo URL must use http:// or https://.');
  if (!validateSafeHttpOrEmpty(cfg.versions?.android?.downloadUrl)) errors.push('Android download URL must be valid http/https.');
  if (!validateSafeHttpOrEmpty(cfg.versions?.web?.downloadUrl)) errors.push('Web URL must be valid http/https.');
  if (!validateSemverString(cfg.versions?.android?.minSupportedVersion)) errors.push('Android minSupportedVersion must be semver (e.g. 1.0.50).');
  if (!validateSemverString(cfg.versions?.android?.latestVersion)) errors.push('Android latestVersion must be semver (e.g. 1.0.102).');
  if (!validateSemverString(cfg.versions?.web?.minSupportedVersion)) errors.push('Web minSupportedVersion must be semver (e.g. 1.0.50).');
  if (!validateSemverString(cfg.versions?.web?.latestVersion)) errors.push('Web latestVersion must be semver (e.g. 1.0.102).');
  return { valid: errors.length === 0, errors };
}

function mergeWithDefaults(raw: Partial<AppConfigurationPayload> | null | undefined): AppConfigurationPayload {
  const r = raw || {};
  return {
    versionNumber: Number(r.versionNumber || DEFAULT_APP_CONFIGURATION.versionNumber),
    cacheVersion: r.cacheVersion || DEFAULT_APP_CONFIGURATION.cacheVersion,
    branding: { ...DEFAULT_APP_CONFIGURATION.branding, ...(r.branding || {}) },
    announcement: { ...DEFAULT_APP_CONFIGURATION.announcement, ...(r.announcement || {}) },
    maintenance: {
      ...DEFAULT_APP_CONFIGURATION.maintenance,
      ...(r.maintenance || {}),
      allowedEmails: Array.isArray(r.maintenance?.allowedEmails)
        ? r.maintenance!.allowedEmails
        : DEFAULT_APP_CONFIGURATION.maintenance.allowedEmails,
    },
    homeScreen: {
      featuredExams: Array.isArray(r.homeScreen?.featuredExams)
        ? r.homeScreen!.featuredExams
        : DEFAULT_APP_CONFIGURATION.homeScreen.featuredExams,
      sections: Array.isArray(r.homeScreen?.sections) && r.homeScreen!.sections.length > 0
        ? r.homeScreen!.sections
        : DEFAULT_APP_CONFIGURATION.homeScreen.sections,
      quickActions: Array.isArray(r.homeScreen?.quickActions) && r.homeScreen!.quickActions.length > 0
        ? r.homeScreen!.quickActions
        : DEFAULT_APP_CONFIGURATION.homeScreen.quickActions,
    },
    versions: {
      android: { ...DEFAULT_APP_CONFIGURATION.versions.android, ...(r.versions?.android || {}) },
      web: { ...DEFAULT_APP_CONFIGURATION.versions.web, ...(r.versions?.web || {}) },
    },
    killSwitches: { ...DEFAULT_APP_CONFIGURATION.killSwitches, ...(r.killSwitches || {}) },
    updatedAt: r.updatedAt,
    updatedBy: r.updatedBy,
  };
}

export function getLocalLiveConfiguration(): AppConfigurationPayload {
  if (inMemoryLiveConfig) return inMemoryLiveConfig;
  const raw = safeGetStorage(KEY_LIVE_CONFIG);
  if (raw) {
    try {
      inMemoryLiveConfig = mergeWithDefaults(JSON.parse(raw));
      return inMemoryLiveConfig;
    } catch {}
  }
  inMemoryLiveConfig = mergeWithDefaults(DEFAULT_APP_CONFIGURATION);
  return inMemoryLiveConfig;
}

function syncLegacyAppConfigBridge(cfg: AppConfigurationPayload): void {
  try {
    const currentLegacy = appConfigService.getConfig();
    appConfigService.applySnapshotFromCenter?.({
      ...currentLegacy,
      version: cfg.versions.web.latestVersion,
      minSupportedVersion: cfg.versions.android.minSupportedVersion,
      maintenance: {
        ...currentLegacy.maintenance,
        enabled: cfg.maintenance.enabled,
        title: cfg.maintenance.title,
        message: cfg.maintenance.message,
        allowAdminBypass: cfg.maintenance.allowAdminBypass,
        allowedEmails: cfg.maintenance.allowedEmails,
        estimatedEndTime: cfg.maintenance.estimatedEndTime || undefined,
        contactSupportUrl: cfg.maintenance.contactSupportUrl,
      },
      broadcast: {
        ...currentLegacy.broadcast,
        enabled: cfg.announcement.enabled,
        type: cfg.announcement.type,
        message: cfg.announcement.message,
        actionText: cfg.announcement.actionText,
      },
      versionControl: {
        latestVersion: cfg.versions.android.latestVersion,
        minSupportedVersion: cfg.versions.android.minSupportedVersion,
        forceUpdate: cfg.versions.android.forceUpdate,
        downloadUrl: cfg.versions.android.downloadUrl,
        releaseNotes: cfg.versions.android.releaseNotes,
        title: cfg.versions.android.updateTitle,
        message: cfg.versions.android.updateMessage,
      },
      killSwitches: { ...cfg.killSwitches },
    });
  } catch {}
}

export function invalidateConfigCache(newConfig?: AppConfigurationPayload): void {
  if (newConfig) {
    const merged = mergeWithDefaults(newConfig);
    const prevJson = inMemoryLiveConfig ? JSON.stringify(inMemoryLiveConfig) : null;
    const nextJson = JSON.stringify(merged);
    if (prevJson === nextJson) return;
    inMemoryLiveConfig = merged;
    safeSetStorage(KEY_LIVE_CONFIG, nextJson);
    syncLegacyAppConfigBridge(inMemoryLiveConfig);
  } else {
    inMemoryLiveConfig = null;
    hasFetchedLiveFromCloud = false;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(KEY_LIVE_CONFIG);
      } catch {}
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('disha_app_config_center_updated', { detail: inMemoryLiveConfig }));
  }
}

export async function fetchLiveAppConfiguration(forceRefresh = false): Promise<AppConfigurationPayload> {
  if (!forceRefresh && hasFetchedLiveFromCloud && inMemoryLiveConfig) return inMemoryLiveConfig;
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data: rows, error } = await supabase
        .from('app_settings')
        .select('key, value, updated_at, updated_by')
        .in('key', ['app_global_configuration_live', 'users_app_control_v2']);

      if (!error && Array.isArray(rows) && rows.length > 0) {
        const liveRow = rows.find((r: any) => r.key === 'app_global_configuration_live');
        const controlRow = rows.find((r: any) => r.key === 'users_app_control_v2');

        const baseVal = (liveRow?.value as Partial<AppConfigurationPayload>) || {};
        const liveTs = liveRow?.updated_at ? Date.parse(liveRow.updated_at) : 0;
        const controlTs = controlRow?.updated_at ? Date.parse(controlRow.updated_at) : 0;
        const useControlOverlay = Boolean(
          controlRow?.value && (!liveRow?.value || controlTs >= liveTs)
        );

        let effectiveVal: Partial<AppConfigurationPayload> = { ...baseVal };
        let effectiveUpdatedAt = liveRow?.updated_at || (baseVal as any).updatedAt;
        let effectiveUpdatedBy = liveRow?.updated_by || (baseVal as any).updatedBy;

        if (useControlOverlay) {
          const ctrl = controlRow!.value as any;
          if (ctrl?.status) {
            effectiveVal = {
              ...effectiveVal,
              announcement: {
                ...(effectiveVal.announcement || DEFAULT_APP_CONFIGURATION.announcement),
                enabled: Boolean(ctrl.status.noticeStripEnabled),
                type: ctrl.status.noticeStripType ?? effectiveVal.announcement?.type ?? 'info',
                message: ctrl.status.noticeStripText ?? effectiveVal.announcement?.message ?? '',
                actionTab: ctrl.status.noticeStripActionTab ?? effectiveVal.announcement?.actionTab ?? 'home',
              },
            };
          }
          effectiveUpdatedAt = controlRow!.updated_at || effectiveUpdatedAt;
          effectiveUpdatedBy = controlRow!.updated_by || effectiveUpdatedBy;
        }

        const merged = mergeWithDefaults({
          ...effectiveVal,
          updatedAt: effectiveUpdatedAt,
          updatedBy: effectiveUpdatedBy,
        });
        hasFetchedLiveFromCloud = true;
        invalidateConfigCache(merged);
        return merged;
      }
    } catch {}
  }
  return getLocalLiveConfiguration();
}

export async function fetchDraftAppConfiguration(): Promise<AppConfigurationPayload> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'app_global_configuration_draft')
        .maybeSingle();
      if (!error && data?.value) {
        const merged = mergeWithDefaults(data.value as Partial<AppConfigurationPayload>);
        inMemoryDraftConfig = merged;
        safeSetStorage(KEY_DRAFT_CONFIG, JSON.stringify(merged));
        return merged;
      }
    } catch {}
  }
  if (inMemoryDraftConfig) return inMemoryDraftConfig;
  const raw = safeGetStorage(KEY_DRAFT_CONFIG);
  if (raw) {
    try {
      return mergeWithDefaults(JSON.parse(raw));
    } catch {}
  }
  return getLocalLiveConfiguration();
}

export async function fetchConfigurationVersions(): Promise<AppConfigurationVersionRecord[]> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('app_configuration_versions')
        .select('*')
        .order('version_number', { ascending: false })
        .limit(30);
      if (!error && Array.isArray(data)) {
        const mapped: AppConfigurationVersionRecord[] = data.map((r: any) => ({
          id: r.id,
          versionNumber: Number(r.version_number),
          status: r.status,
          configPayload: mergeWithDefaults(r.config_payload),
          releaseNotes: r.release_notes || '',
          scheduledFor: r.scheduled_for || null,
          isEmergencyKillSwitch: Boolean(r.is_emergency_kill_switch),
          createdByEmail: r.created_by_email,
          publishedByEmail: r.published_by_email,
          publishedAt: r.published_at,
          createdAt: r.created_at,
        }));
        inMemoryVersions = mapped;
        safeSetStorage(KEY_VERSIONS_CACHE, JSON.stringify(mapped));
        return mapped;
      }
    } catch {}
  }
  return inMemoryVersions;
}

export async function saveOrPublishAppConfiguration(params: {
  mode: 'draft' | 'publish' | 'schedule';
  config: AppConfigurationPayload;
  releaseNotes: string;
  scheduledFor?: string | null;
  actorEmail?: string;
}): Promise<{ success: boolean; config?: AppConfigurationPayload; error?: string }> {
  const validation = validateAppConfiguration(params.config);
  if (!validation.valid) {
    return { success: false, error: validation.errors.join(' ') };
  }

  if (params.mode === 'publish') {
    const vcWarning =
      validateVersionControl((params.config as any)?.versions?.android) ||
      validateVersionControl((params.config as any)?.versions?.web);
    if (vcWarning) {
      return { success: false, error: vcWarning };
    }
  }

  const actionMap = {
    draft: 'save_draft_config',
    publish: 'publish_config',
    schedule: 'schedule_config',
  } as const;

  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.functions.invoke('admin-crm-config', {
        body: {
          action: actionMap[params.mode],
          config: params.config,
          releaseNotes: params.releaseNotes,
          scheduledFor: params.scheduledFor || null,
        },
      });
      if (!error && data?.success) {
        const nextCfg = mergeWithDefaults(data.config);
        if (params.mode === 'publish') {
          invalidateConfigCache(nextCfg);
        } else {
          inMemoryDraftConfig = nextCfg;
          safeSetStorage(KEY_DRAFT_CONFIG, JSON.stringify(nextCfg));
        }
        return { success: true, config: nextCfg };
      }
      if (data?.error) {
        return { success: false, error: data.error };
      }
    } catch {}

    // Direct Supabase app_settings fallback when Edge Function is unavailable (requires admin RLS session)
    try {
      const nextVer = (inMemoryVersions[0]?.versionNumber || params.config.versionNumber || 1) + 1;
      const stamped: AppConfigurationPayload = {
        ...params.config,
        versionNumber: nextVer,
        cacheVersion: `cfg_v${nextVer}_${Date.now()}`,
        updatedAt: new Date().toISOString(),
        updatedBy: params.actorEmail || 'admin',
      };
      const targetKey =
        params.mode === 'publish' ? 'app_global_configuration_live' : 'app_global_configuration_draft';
      const { error: upsertErr } = await supabase.from('app_settings').upsert(
        {
          key: targetKey,
          value: stamped,
          updated_at: new Date().toISOString(),
          updated_by: params.actorEmail || 'admin',
        },
        { onConflict: 'key' }
      );
      if (upsertErr) {
        return { success: false, error: `Cloud save failed: ${upsertErr.message}` };
      }
      if (params.mode === 'publish') {
        invalidateConfigCache(stamped);
      } else {
        inMemoryDraftConfig = stamped;
        safeSetStorage(KEY_DRAFT_CONFIG, JSON.stringify(stamped));
      }
      return { success: true, config: stamped };
    } catch (fallbackErr: any) {
      return { success: false, error: fallbackErr?.message || 'Cloud save failed' };
    }
  }

  // Fallback atomic local/test execution
  const nextVer = (inMemoryVersions[0]?.versionNumber || params.config.versionNumber || 1) + 1;
  const stamped: AppConfigurationPayload = {
    ...params.config,
    versionNumber: nextVer,
    cacheVersion: `cfg_v${nextVer}_${Date.now()}`,
    updatedAt: new Date().toISOString(),
    updatedBy: params.actorEmail || 'admin',
  };

  if (params.mode === 'publish') {
    inMemoryVersions = inMemoryVersions.map((v) =>
      v.status === 'published' ? { ...v, status: 'archived' as const } : v
    );
    invalidateConfigCache(stamped);
  } else {
    inMemoryDraftConfig = stamped;
    safeSetStorage(KEY_DRAFT_CONFIG, JSON.stringify(stamped));
  }

  inMemoryVersions.unshift({
    id: `ver_${nextVer}_${Date.now()}`,
    versionNumber: nextVer,
    status: params.mode === 'publish' ? 'published' : params.mode === 'schedule' ? 'scheduled' : 'draft',
    configPayload: stamped,
    releaseNotes: params.releaseNotes,
    scheduledFor: params.scheduledFor || null,
    isEmergencyKillSwitch: false,
    createdByEmail: params.actorEmail || 'admin',
    publishedByEmail: params.mode === 'publish' ? (params.actorEmail || 'admin') : null,
    publishedAt: params.mode === 'publish' ? new Date().toISOString() : null,
    createdAt: new Date().toISOString(),
  });
  safeSetStorage(KEY_VERSIONS_CACHE, JSON.stringify(inMemoryVersions));

  return { success: true, config: stamped };
}

export async function rollbackAppConfigurationVersion(
  versionId: string,
  reason: string,
  actorEmail = 'admin'
): Promise<{ success: boolean; config?: AppConfigurationPayload; error?: string }> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.functions.invoke('admin-crm-config', {
        body: { action: 'rollback_config', versionId, reason },
      });
      if (!error && data?.success) {
        const nextCfg = mergeWithDefaults(data.config);
        invalidateConfigCache(nextCfg);
        return { success: true, config: nextCfg };
      }
      return {
        success: false,
        error: data?.error || error?.message || 'Rollback Edge Function failed.',
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Rollback request failed.',
      };
    }
  }

  const target = inMemoryVersions.find((v) => v.id === versionId);
  if (!target) return { success: false, error: 'Target configuration version not found' };

  const nextVer = (inMemoryVersions[0]?.versionNumber || 1) + 1;
  const restored: AppConfigurationPayload = {
    ...target.configPayload,
    versionNumber: nextVer,
    cacheVersion: `cfg_v${nextVer}_rb_${Date.now()}`,
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail,
  };

  inMemoryVersions = inMemoryVersions.map((v) =>
    v.status === 'published' ? { ...v, status: 'rolled_back' as const } : v
  );
  inMemoryVersions.unshift({
    id: `ver_${nextVer}_rb_${Date.now()}`,
    versionNumber: nextVer,
    status: 'published',
    configPayload: restored,
    releaseNotes: `Rollback to v${target.versionNumber}: ${reason}`,
    isEmergencyKillSwitch: false,
    createdByEmail: actorEmail,
    publishedByEmail: actorEmail,
    publishedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  });
  invalidateConfigCache(restored);
  return { success: true, config: restored };
}

export async function toggleEmergencyKillSwitch(
  switchKey: keyof EmergencyKillSwitches | 'maintenance_mode',
  enabled: boolean,
  reason: string,
  maintenanceMessage?: string
): Promise<{ success: boolean; config?: AppConfigurationPayload; error?: string }> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.functions.invoke('admin-crm-config', {
        body: {
          action: 'emergency_kill_switch',
          switchKey,
          enabled,
          reason,
          message: maintenanceMessage,
        },
      });
      if (!error && data?.success) {
        const nextCfg = mergeWithDefaults(data.config);
        invalidateConfigCache(nextCfg);
        return { success: true, config: nextCfg };
      }
      return {
        success: false,
        error: data?.error || error?.message || 'Emergency kill switch Edge Function failed.',
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Emergency kill switch request failed.',
      };
    }
  }

  const current = getLocalLiveConfiguration();
  const next: AppConfigurationPayload = {
    ...current,
    maintenance: switchKey === 'maintenance_mode'
      ? { ...current.maintenance, enabled, message: maintenanceMessage || current.maintenance.message }
      : current.maintenance,
    killSwitches: switchKey === 'maintenance_mode'
      ? current.killSwitches
      : { ...current.killSwitches, [switchKey]: enabled },
    cacheVersion: `cfg_kill_${Date.now()}`,
    updatedAt: new Date().toISOString(),
  };
  invalidateConfigCache(next);
  return { success: true, config: next };
}

// ============================================================================
// EXTENDED FEATURE CONTROL MANAGER (REUSES public.feature_access)
// ============================================================================

export const CORE_CONFIG_FEATURES: FeatureControlItem[] = [
  { featureKey: 'pyq_practice', category: 'practice', titleHi: 'PYQ विगत वर्ष प्रश्न अभ्यास', titleEn: 'PYQ Practice', isEnabled: true, accessLevel: 'both', dailyLimit: 30, monthlyLimit: 600, upgradeRequired: false, customLockMessage: 'दैनिक मुफ़्त PYQ प्रश्न सीमा समाप्त।', allowedExams: [], scheduledEnableAt: null, scheduledDisableAt: null, maintenanceMessage: null, featureConfig: { showSourceBadge: true }, sortOrder: 1 },
  { featureKey: 'mcq_practice', category: 'practice', titleHi: 'अभ्यास मोड (MCQ Practice)', titleEn: 'Practice Mode', isEnabled: true, accessLevel: 'both', dailyLimit: 40, monthlyLimit: 800, upgradeRequired: false, customLockMessage: 'दैनिक अभ्यास मोड सीमा समाप्त।', allowedExams: [], scheduledEnableAt: null, scheduledDisableAt: null, maintenanceMessage: null, featureConfig: {}, sortOrder: 2 },
  { featureKey: 'mock_tests', category: 'tests', titleHi: 'मॉक टेस्ट (Mock Test)', titleEn: 'Mock Test', isEnabled: true, accessLevel: 'premium', dailyLimit: 1, monthlyLimit: 8, upgradeRequired: true, customLockMessage: 'फुल मॉक टेस्ट VIP पास में अनलॉक होते हैं।', allowedExams: [], scheduledEnableAt: null, scheduledDisableAt: null, maintenanceMessage: null, featureConfig: { negativeMarking: true }, sortOrder: 3 },
  { featureKey: 'combined_practice_test', category: 'tests', titleHi: 'संयुक्त अभ्यास टेस्ट', titleEn: 'Combined Practice Test', isEnabled: true, accessLevel: 'both', dailyLimit: 2, monthlyLimit: 20, upgradeRequired: false, customLockMessage: 'संयुक्त अभ्यास टेस्ट सीमा पूर्ण।', allowedExams: [], scheduledEnableAt: null, scheduledDisableAt: null, maintenanceMessage: null, featureConfig: { maxQuestionsPerTest: 50 }, sortOrder: 6 },
  { featureKey: 'mistake_bank', category: 'practice', titleHi: 'मिस्टेक बैंक', titleEn: 'Mistake Bank', isEnabled: true, accessLevel: 'premium', dailyLimit: 3, monthlyLimit: 30, upgradeRequired: true, customLockMessage: 'मिस्टेक बैंक VIP पास में शामिल है।', allowedExams: [], scheduledEnableAt: null, scheduledDisableAt: null, maintenanceMessage: null, featureConfig: {}, sortOrder: 10 },
  { featureKey: 'bookmarks', category: 'practice', titleHi: 'बुकमार्क्स (Bookmarks)', titleEn: 'Bookmarks', isEnabled: true, accessLevel: 'both', dailyLimit: 50, monthlyLimit: 500, upgradeRequired: false, customLockMessage: 'बुकमार्क सीमा पूर्ण।', allowedExams: [], scheduledEnableAt: null, scheduledDisableAt: null, maintenanceMessage: null, featureConfig: {}, sortOrder: 11 },
  { featureKey: 'revision_tracker', category: 'practice', titleHi: 'रिवीज़न सिस्टम', titleEn: 'Revision System', isEnabled: true, accessLevel: 'free', dailyLimit: null, monthlyLimit: null, upgradeRequired: false, customLockMessage: null, allowedExams: [], scheduledEnableAt: null, scheduledDisableAt: null, maintenanceMessage: null, featureConfig: {}, sortOrder: 12 },
  { featureKey: 'leaderboard', category: 'social', titleHi: 'लीडरबोर्ड एवं रैंकिंग', titleEn: 'Leaderboard', isEnabled: true, accessLevel: 'free', dailyLimit: null, monthlyLimit: null, upgradeRequired: false, customLockMessage: null, allowedExams: [], scheduledEnableAt: null, scheduledDisableAt: null, maintenanceMessage: null, featureConfig: {}, sortOrder: 15 },
  { featureKey: 'daily_challenge', category: 'tests', titleHi: 'दैनिक चैलेंज', titleEn: 'Daily Challenge', isEnabled: true, accessLevel: 'free', dailyLimit: 1, monthlyLimit: 30, upgradeRequired: false, customLockMessage: null, allowedExams: [], scheduledEnableAt: null, scheduledDisableAt: null, maintenanceMessage: null, featureConfig: { questionCount: 20 }, sortOrder: 16 },
  { featureKey: 'performance_analytics', category: 'analytics', titleHi: 'छात्र विश्लेषण', titleEn: 'Student Analytics', isEnabled: true, accessLevel: 'both', dailyLimit: null, monthlyLimit: null, upgradeRequired: false, customLockMessage: null, allowedExams: [], scheduledEnableAt: null, scheduledDisableAt: null, maintenanceMessage: null, featureConfig: {}, sortOrder: 17 },
];

export async function fetchFeatureControlList(): Promise<FeatureControlItem[]> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('feature_access')
        .select('*')
        .order('sort_order', { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped: FeatureControlItem[] = data.map((r: any) => ({
          featureKey: r.feature_key,
          category: r.category || 'general',
          titleHi: r.title_hi,
          titleEn: r.title_en,
          isEnabled: Boolean(r.is_enabled),
          accessLevel: r.access_level || 'both',
          dailyLimit: r.daily_limit !== undefined ? r.daily_limit : r.free_daily_limit ?? null,
          monthlyLimit: r.monthly_limit ?? null,
          upgradeRequired: Boolean(r.upgrade_required),
          customLockMessage: r.custom_lock_message || null,
          allowedExams: Array.isArray(r.allowed_exams) ? r.allowed_exams : [],
          scheduledEnableAt: r.scheduled_enable_at || null,
          scheduledDisableAt: r.scheduled_disable_at || null,
          maintenanceMessage: r.maintenance_message || null,
          featureConfig: r.feature_config && typeof r.feature_config === 'object' ? r.feature_config : {},
          sortOrder: Number(r.sort_order ?? 0),
        }));
        inMemoryFeatures = mapped;
        safeSetStorage(KEY_FEATURE_CACHE, JSON.stringify(mapped));
        return mapped;
      }
    } catch {}
  }

  if (inMemoryFeatures.length > 0) return inMemoryFeatures;
  const cached = safeGetStorage(KEY_FEATURE_CACHE);
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 0) {
        inMemoryFeatures = parsed;
        return parsed;
      }
    } catch {}
  }
  inMemoryFeatures = [...CORE_CONFIG_FEATURES];
  return inMemoryFeatures;
}

export async function saveFeatureControlItem(
  item: FeatureControlItem,
  actorEmail = 'admin'
): Promise<{ success: boolean; error?: string }> {
  // Update local cache + existing featureAccessService rule
  const idx = inMemoryFeatures.findIndex((f) => f.featureKey === item.featureKey);
  if (idx >= 0) {
    inMemoryFeatures[idx] = { ...item };
  } else {
    inMemoryFeatures.push({ ...item });
  }
  safeSetStorage(KEY_FEATURE_CACHE, JSON.stringify(inMemoryFeatures));

  await saveFeatureRuleToCloud({
    feature_key: item.featureKey,
    category: item.category,
    title_hi: item.titleHi,
    title_en: item.titleEn,
    access_level: item.accessLevel,
    free_daily_limit: item.dailyLimit,
    daily_limit: item.dailyLimit,
    monthly_limit: item.monthlyLimit,
    upgrade_required: item.upgradeRequired,
    custom_lock_message: item.customLockMessage,
    is_enabled: item.isEnabled,
    sort_order: item.sortOrder,
  });

  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('feature_access').upsert(
        {
          feature_key: item.featureKey,
          category: item.category,
          title_hi: item.titleHi,
          title_en: item.titleEn,
          access_level: item.accessLevel,
          daily_limit: item.dailyLimit,
          monthly_limit: item.monthlyLimit,
          free_daily_limit: item.dailyLimit,
          upgrade_required: item.upgradeRequired,
          custom_lock_message: item.customLockMessage,
          allowed_exams: item.allowedExams,
          scheduled_enable_at: item.scheduledEnableAt,
          scheduled_disable_at: item.scheduledDisableAt,
          maintenance_message: item.maintenanceMessage,
          feature_config: item.featureConfig,
          is_enabled: item.isEnabled,
          sort_order: item.sortOrder,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'feature_key' }
      );
      if (error) return { success: false, error: error.message };

      await supabase.from('admin_audit_logs').insert({
        module: 'feature_control',
        action: 'FEATURE_CONTROL_UPDATE',
        target_type: 'feature_access',
        target_id: item.featureKey,
        actor_email: actorEmail,
        actor_role: 'admin',
        reason: `Updated ${item.featureKey} (enabled=${item.isEnabled}, level=${item.accessLevel})`,
        details: item as any,
      });

      await fetchFeatureRulesFromCloud().catch(() => {});
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to save feature control' };
    }
  }

  return { success: true };
}

// ============================================================================
// SHARED MODULE INTEGRATION: GLOBAL CONFIG + STUDENT OVERRIDE RESOLVER
// ============================================================================

export function evaluateEffectiveFeatureAccess(
  feature: FeatureControlItem,
  options: {
    userProfile?: UserProfile | null;
    examName?: string | null;
    studentOverride?: StudentEntitlementOverride | null;
    globalConfig?: AppConfigurationPayload | null;
    nowMs?: number;
  }
): { allowed: boolean; reason: string; message?: string } {
  const nowMs = options.nowMs ?? Date.now();
  const cfg = options.globalConfig || getLocalLiveConfiguration();

  // 1. Maintenance Mode check
  if (cfg.maintenance?.enabled) {
    const email = (options.userProfile?.email || '').trim().toLowerCase();
    const isAdminBypass =
      cfg.maintenance.allowAdminBypass &&
      Boolean(email) &&
      cfg.maintenance.allowedEmails.some((e) => e.trim().toLowerCase() === email);
    if (!isAdminBypass) {
      return {
        allowed: false,
        reason: 'maintenance_mode',
        message: cfg.maintenance.message,
      };
    }
  }

  // 2. Emergency kill switches
  if (cfg.killSwitches?.disableAITutor && (feature.featureKey === 'ai_tutor' || feature.featureKey === 'disha_ai')) {
    return { allowed: false, reason: 'kill_switch_active', message: 'AI Tutor is temporarily paused by administrator.' };
  }
  if (cfg.killSwitches?.disableLiveBattles && feature.featureKey === 'live_battle') {
    return { allowed: false, reason: 'kill_switch_active', message: 'Live Quiz Battle is temporarily paused by administrator.' };
  }

  // 3. CRITICAL INVARIANT: A globally disabled feature MUST NOT become accessible via manual student override
  if (!feature.isEnabled || feature.accessLevel === 'disabled') {
    return {
      allowed: false,
      reason: 'globally_disabled',
      message: feature.maintenanceMessage || 'यह सुविधा वर्तमान में व्यवस्थापक द्वारा बंद है।',
    };
  }

  // 4. Feature Scheduled Windows
  if (feature.scheduledEnableAt && Date.parse(feature.scheduledEnableAt) > nowMs) {
    return {
      allowed: false,
      reason: 'not_yet_scheduled',
      message: feature.maintenanceMessage || 'यह सुविधा निर्धारित समय पर प्रारंभ होगी।',
    };
  }
  if (feature.scheduledDisableAt && Date.parse(feature.scheduledDisableAt) <= nowMs) {
    return {
      allowed: false,
      reason: 'schedule_expired',
      message: feature.maintenanceMessage || 'इस सुविधा की निर्धारित अवधि समाप्त हो चुकी है।',
    };
  }

  // 5. Exam-wise availability
  if (options.examName && Array.isArray(feature.allowedExams) && feature.allowedExams.length > 0) {
    if (!feature.allowedExams.some((ex) => ex.toLowerCase() === options.examName!.toLowerCase())) {
      return {
        allowed: false,
        reason: 'exam_not_enabled',
        message: `यह सुविधा ${options.examName} परीक्षा के लिए सक्रिय नहीं है।`,
      };
    }
  }

  // 6. Individual student entitlement override (only evaluated when globally enabled)
  const ov = options.studentOverride;
  if (ov && ov.isActive && (!ov.expiresAt || Date.parse(ov.expiresAt) > nowMs)) {
    if (ov.overrideType === 'revoke') {
      return { allowed: false, reason: 'admin_override_revoked', message: 'यह सुविधा आपके खाते के लिए प्रतिबंधित है।' };
    }
    if (ov.overrideType === 'grant') {
      return { allowed: true, reason: 'admin_override_granted' };
    }
  }

  // 7. Standard Free / Premium entitlement evaluation
  const baseAccess = canAccess(feature.featureKey, options.userProfile);
  return {
    allowed: baseAccess.allowed,
    reason: baseAccess.reason || (baseAccess.allowed ? 'allowed' : 'locked'),
    message: baseAccess.message,
  };
}
