/**
 * DISHA PYQ – Advanced Ad Monetization Optimization Service
 * Handles Smart Placement Priority, A/B Experimentation, Anomaly Alerting,
 * Telemetry Failure Analysis, RBAC Permissions, and Configuration Versioning.
 */

import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import {
  AdFormat,
  AdMobConfig,
  AdminAdMobRole,
  AdMobConfigVersion,
  AdMobExperiment,
  AdMobSmartAlert,
  AdMobRequestTelemetry,
  AdMobAdvancedAnalyticsSummary,
  PlacementPerformanceMetric,
  SmartAlertStatus,
  ScreenId,
} from '../../types/admob';
import {
  DEFAULT_ADMOB_CONFIG,
  GOOGLE_TEST_AD_UNITS,
  loadAdMobConfig,
  saveAdMobConfig,
  fetchAdMobAnalytics,
} from '../../utils/admobService';

// Local caches for offline & test determinism
const STORAGE_KEY_VERSIONS = 'disha_admob_versions_v1';
const STORAGE_KEY_EXPERIMENTS = 'disha_admob_experiments_v1';
const STORAGE_KEY_ALERTS = 'disha_admob_alerts_v1';

let inMemoryVersions: AdMobConfigVersion[] = [];
let inMemoryExperiments: AdMobExperiment[] = [];
let inMemoryAlerts: AdMobSmartAlert[] = [];

const isTestEnv = () =>
  typeof process !== 'undefined' && (process.env.VITEST || process.env.NODE_ENV === 'test');

export function resetAdOptimizationStateForTesting(): void {
  inMemoryVersions = [];
  inMemoryExperiments = [];
  inMemoryAlerts = [];
}

// ============================================================================
// 1. Admin Role-Based Access Control (RBAC)
// ============================================================================

export interface AdMobRolePermissions {
  canViewAnalytics: boolean;
  canEditPlacements: boolean;
  canEditFrequency: boolean;
  canEditUnitIds: boolean;
  canTriggerKillSwitch: boolean;
  canManageExperiments: boolean;
  canRollbackConfig: boolean;
  canManageAlerts: boolean;
}

export function getAdminAdMobPermissions(role: AdminAdMobRole = 'super_admin'): AdMobRolePermissions {
  switch (role) {
    case 'super_admin':
      return {
        canViewAnalytics: true,
        canEditPlacements: true,
        canEditFrequency: true,
        canEditUnitIds: true,
        canTriggerKillSwitch: true,
        canManageExperiments: true,
        canRollbackConfig: true,
        canManageAlerts: true,
      };
    case 'monetization_manager':
      return {
        canViewAnalytics: true,
        canEditPlacements: true,
        canEditFrequency: true,
        canEditUnitIds: false, // Credential IDs locked to Super Admin
        canTriggerKillSwitch: true,
        canManageExperiments: true,
        canRollbackConfig: true,
        canManageAlerts: true,
      };
    case 'analyst':
      return {
        canViewAnalytics: true,
        canEditPlacements: false,
        canEditFrequency: false,
        canEditUnitIds: false,
        canTriggerKillSwitch: false,
        canManageExperiments: false,
        canRollbackConfig: false,
        canManageAlerts: false,
      };
    case 'support':
    default:
      return {
        canViewAnalytics: false,
        canEditPlacements: false,
        canEditFrequency: false,
        canEditUnitIds: false,
        canTriggerKillSwitch: false,
        canManageExperiments: false,
        canRollbackConfig: false,
        canManageAlerts: false,
      };
  }
}

// ============================================================================
// 2. Student Experience & Exam Integrity Guardrails
// ============================================================================

export interface StudentContextGuard {
  isInActiveTest?: boolean;
  isSubmittingTest?: boolean;
  isProcessingResult?: boolean;
  isOnCheckoutOrPayment?: boolean;
  isLowMemoryDevice?: boolean;
}

/**
 * Guaranteed protection rule: returns TRUE if ads must be suppressed.
 */
export function shouldSuppressAdsForStudentContext(ctx: StudentContextGuard): boolean {
  if (ctx.isInActiveTest) return true;
  if (ctx.isSubmittingTest) return true;
  if (ctx.isProcessingResult) return true;
  if (ctx.isOnCheckoutOrPayment) return true;
  if (ctx.isLowMemoryDevice) return true;
  return false;
}

// ============================================================================
// 3. Configuration Versioning & Instant Rollback
// ============================================================================

export async function fetchAdMobConfigVersions(): Promise<AdMobConfigVersion[]> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('admob_config_versions')
        .select('*')
        .order('version_number', { ascending: false })
        .limit(30);

      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped: AdMobConfigVersion[] = data.map((row) => ({
          id: row.id,
          versionNumber: Number(row.version_number),
          configSnapshot: row.config_snapshot as AdMobConfig,
          changeSummary: row.change_summary,
          changedBy: row.changed_by,
          adminRole: (row.admin_role || 'super_admin') as AdminAdMobRole,
          isActive: Boolean(row.is_active),
          createdAt: row.created_at,
        }));
        inMemoryVersions = mapped;
        if (typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem(STORAGE_KEY_VERSIONS, JSON.stringify(mapped));
          } catch {}
        }
        return mapped;
      }
    } catch (err) {
      console.warn('[AdOptimization] Failed to fetch config versions:', err);
    }
  }

  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_VERSIONS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          inMemoryVersions = parsed;
          return parsed;
        }
      }
    } catch {}
  }

  if (inMemoryVersions.length === 0) {
    inMemoryVersions = [
      {
        id: 'ver_baseline_1',
        versionNumber: 1,
        configSnapshot: loadAdMobConfig(),
        changeSummary: 'Initial baseline AdMob configuration',
        changedBy: 'system',
        adminRole: 'super_admin',
        isActive: true,
        createdAt: new Date().toISOString(),
      },
    ];
  }

  return inMemoryVersions;
}

export async function saveVersionedAdMobConfig(
  config: AdMobConfig,
  summary: string,
  adminEmail: string = 'admin',
  role: AdminAdMobRole = 'super_admin'
): Promise<{ success: boolean; versionNumber?: number; error?: string }> {
  const perms = getAdminAdMobPermissions(role);
  if (!perms.canEditPlacements && !perms.canEditFrequency) {
    return {
      success: false,
      error: `Role '${role}' is not authorized to modify AdMob configurations.`,
    };
  }

  const nextVerNum =
    inMemoryVersions.length > 0
      ? Math.max(...inMemoryVersions.map((v) => v.versionNumber)) + 1
      : 1;

  const newVersion: AdMobConfigVersion = {
    id: `ver_${Date.now()}_${nextVerNum}`,
    versionNumber: nextVerNum,
    configSnapshot: { ...config, lastUpdated: new Date().toISOString(), updatedBy: adminEmail },
    changeSummary: summary || 'Configuration updated',
    changedBy: adminEmail,
    adminRole: role,
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  // Mark prior inactive locally
  inMemoryVersions = [
    newVersion,
    ...inMemoryVersions.map((v) => ({ ...v, isActive: false })),
  ].slice(0, 30);

  saveAdMobConfig(newVersion.configSnapshot);

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY_VERSIONS, JSON.stringify(inMemoryVersions));
    } catch {}
  }

  if (isTestEnv() || !isSupabaseConfigured()) {
    return { success: true, versionNumber: nextVerNum };
  }

  try {
    const { hasSupabaseSession } = await import('../../lib/supabaseGuards');
    if (!(await hasSupabaseSession())) {
      return { success: false, error: 'Session expired. Please sign in again to save AdMob config.' };
    }
    const { data, error } = await supabase.rpc('admin_save_admob_config_versioned', {
      p_config: newVersion.configSnapshot,
      p_summary: summary,
      p_admin_email: adminEmail,
    });

    if (error) {
      return { success: false, error: error.message };
    }
    if (data && data.success === false) {
      return { success: false, error: data.error };
    }

    return {
      success: true,
      versionNumber: data?.version_number || nextVerNum,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Cloud versioning error' };
  }
}

export async function rollbackAdMobConfigVersion(
  versionId: string,
  adminEmail: string = 'admin',
  role: AdminAdMobRole = 'super_admin'
): Promise<{ success: boolean; error?: string }> {
  const perms = getAdminAdMobPermissions(role);
  if (!perms.canRollbackConfig) {
    return { success: false, error: `Role '${role}' cannot rollback configurations.` };
  }

  const versions = await fetchAdMobConfigVersions();
  const target = versions.find((v) => v.id === versionId);
  if (!target) {
    return { success: false, error: 'Target configuration version not found.' };
  }

  const res = await saveVersionedAdMobConfig(
    target.configSnapshot,
    `Rollback to v${target.versionNumber}`,
    adminEmail,
    role
  );

  return { success: res.success, error: res.error };
}

// ============================================================================
// 4. Ad Performance A/B Experiments Engine
// ============================================================================

export async function fetchAdMobExperiments(): Promise<AdMobExperiment[]> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('admob_experiments')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        const mapped: AdMobExperiment[] = data.map((row) => ({
          id: row.id,
          name: row.name,
          hypothesis: row.hypothesis,
          experimentType: row.experiment_type,
          status: row.status,
          startDate: row.start_date,
          endDate: row.end_date,
          targetSegment: row.target_segment,
          trafficSplitPercent: Number(row.traffic_split_percent || 50),
          variantALabel: row.variant_a_label,
          variantBLabel: row.variant_b_label,
          variantAConfig: row.variant_a_config || {},
          variantBConfig: row.variant_b_config || {},
          variantAImpressions: Number(row.variant_a_impressions || 0),
          variantBImpressions: Number(row.variant_b_impressions || 0),
          variantARevenueInr: Number(row.variant_a_revenue_inr || 0),
          variantBRevenueInr: Number(row.variant_b_revenue_inr || 0),
          variantAEcpmInr: Number(row.variant_a_ecpm_inr || 0),
          variantBEcpmInr: Number(row.variant_b_ecpm_inr || 0),
          studentDropoffA: Number(row.student_dropoff_a || 1.2),
          studentDropoffB: Number(row.student_dropoff_b || 1.15),
          winnerVariant: row.winner_variant,
          createdBy: row.created_by,
          createdAt: row.created_at,
        }));
        inMemoryExperiments = mapped;
        if (typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem(STORAGE_KEY_EXPERIMENTS, JSON.stringify(mapped));
          } catch {}
        }
        return mapped;
      }
    } catch (err) {
      console.warn('[AdOptimization] Failed to fetch experiments:', err);
    }
  }

  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_EXPERIMENTS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          inMemoryExperiments = parsed;
          return parsed;
        }
      }
    } catch {}
  }

  return inMemoryExperiments;
}

export async function saveAdMobExperiment(
  exp: Partial<AdMobExperiment> & { name: string; hypothesis: string; experimentType: 'placement' | 'frequency' | 'format' },
  adminEmail: string = 'admin',
  role: AdminAdMobRole = 'super_admin'
): Promise<{ success: boolean; experiment?: AdMobExperiment; error?: string }> {
  const perms = getAdminAdMobPermissions(role);
  if (!perms.canManageExperiments) {
    return { success: false, error: `Role '${role}' cannot create or modify experiments.` };
  }

  const now = new Date().toISOString();
  const id = exp.id || `exp_${Date.now()}`;
  const fullExp: AdMobExperiment = {
    id,
    name: exp.name,
    hypothesis: exp.hypothesis,
    experimentType: exp.experimentType,
    status: exp.status || 'RUNNING',
    startDate: exp.startDate || now,
    endDate: exp.endDate,
    targetSegment: exp.targetSegment || 'free_users_all',
    trafficSplitPercent: exp.trafficSplitPercent ?? 50,
    variantALabel: exp.variantALabel || 'Control (Current)',
    variantBLabel: exp.variantBLabel || 'Challenger (Optimized)',
    variantAConfig: exp.variantAConfig || {},
    variantBConfig: exp.variantBConfig || {},
    variantAImpressions: exp.variantAImpressions ?? 0,
    variantBImpressions: exp.variantBImpressions ?? 0,
    variantARevenueInr: exp.variantARevenueInr ?? 0,
    variantBRevenueInr: exp.variantBRevenueInr ?? 0,
    variantAEcpmInr: exp.variantAEcpmInr ?? 0,
    variantBEcpmInr: exp.variantBEcpmInr ?? 0,
    studentDropoffA: exp.studentDropoffA ?? 1.2,
    studentDropoffB: exp.studentDropoffB ?? 1.15,
    winnerVariant: exp.winnerVariant ?? null,
    createdBy: adminEmail,
    createdAt: exp.createdAt || now,
    updatedAt: now,
  };

  const idx = inMemoryExperiments.findIndex((e) => e.id === id);
  if (idx >= 0) {
    inMemoryExperiments[idx] = fullExp;
  } else {
    inMemoryExperiments.unshift(fullExp);
  }

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY_EXPERIMENTS, JSON.stringify(inMemoryExperiments));
    } catch {}
  }

  if (isTestEnv() || !isSupabaseConfigured()) {
    return { success: true, experiment: fullExp };
  }

  try {
    const { error } = await supabase.from('admob_experiments').upsert(
      {
        id: fullExp.id.length === 36 ? fullExp.id : undefined,
        name: fullExp.name,
        hypothesis: fullExp.hypothesis,
        experiment_type: fullExp.experimentType,
        status: fullExp.status,
        start_date: fullExp.startDate,
        end_date: fullExp.endDate,
        target_segment: fullExp.targetSegment,
        traffic_split_percent: fullExp.trafficSplitPercent,
        variant_a_label: fullExp.variantALabel,
        variant_b_label: fullExp.variantBLabel,
        variant_a_config: fullExp.variantAConfig,
        variant_b_config: fullExp.variantBConfig,
        created_by: adminEmail,
        updated_at: now,
      },
      { onConflict: 'id' }
    );

    if (error) return { success: false, error: error.message };
    return { success: true, experiment: fullExp };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save experiment' };
  }
}

export async function approveExperimentWinner(
  expId: string,
  winner: 'A' | 'B',
  adminEmail: string = 'admin',
  role: AdminAdMobRole = 'super_admin'
): Promise<{ success: boolean; error?: string }> {
  const perms = getAdminAdMobPermissions(role);
  if (!perms.canManageExperiments) {
    return { success: false, error: `Role '${role}' is not authorized.` };
  }

  const target = inMemoryExperiments.find((e) => e.id === expId);
  if (!target) {
    return { success: false, error: 'Experiment not found' };
  }

  target.status = 'COMPLETED';
  target.winnerVariant = winner;
  target.endDate = new Date().toISOString();

  const winningDelta = winner === 'B' ? target.variantBConfig : target.variantAConfig;
  const current = loadAdMobConfig();

  // Merge winning delta safely into active config
  const nextConfig: AdMobConfig = {
    ...current,
    ...(winningDelta || {}),
    frequencyControl: {
      ...current.frequencyControl,
      ...(winningDelta?.frequencyControl || {}),
    },
    screenPlacements: {
      ...current.screenPlacements,
      ...(winningDelta?.screenPlacements || {}),
    },
  };

  await saveVersionedAdMobConfig(
    nextConfig,
    `Promoted Experiment "${target.name}" Winner (Variant ${winner})`,
    adminEmail,
    role
  );

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY_EXPERIMENTS, JSON.stringify(inMemoryExperiments));
    } catch {}
  }

  return { success: true };
}

export async function rollbackExperiment(
  expId: string,
  adminEmail: string = 'admin',
  role: AdminAdMobRole = 'super_admin'
): Promise<{ success: boolean; error?: string }> {
  const perms = getAdminAdMobPermissions(role);
  if (!perms.canManageExperiments) {
    return { success: false, error: `Role '${role}' is not authorized.` };
  }

  const target = inMemoryExperiments.find((e) => e.id === expId);
  if (!target) {
    return { success: false, error: 'Experiment not found' };
  }

  target.status = 'ROLLED_BACK';
  target.endDate = new Date().toISOString();

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY_EXPERIMENTS, JSON.stringify(inMemoryExperiments));
    } catch {}
  }

  if (!isTestEnv() && isSupabaseConfigured() && target.id.length === 36) {
    await supabase
      .from('admob_experiments')
      .update({ status: 'ROLLED_BACK', end_date: target.endDate })
      .eq('id', target.id);
  }

  return { success: true };
}

/**
 * Deterministic student A/B bucketing for running experiments.
 */
export function assignStudentExperimentVariant(
  userId: string,
  experiment: AdMobExperiment
): 'A' | 'B' {
  if (experiment.status !== 'RUNNING') return 'A';
  const key = `${userId}_${experiment.id}`;
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  const bucket = hash % 100;
  return bucket < (experiment.trafficSplitPercent ?? 50) ? 'B' : 'A';
}

// ============================================================================
// 5. Smart Ad Anomaly Alerts Sentinel
// ============================================================================

export async function evaluateAndFetchSmartAlerts(
  currentConfig: AdMobConfig = loadAdMobConfig()
): Promise<AdMobSmartAlert[]> {
  const generated: AdMobSmartAlert[] = [];
  const now = new Date().toISOString();

  // Rule 1: Production Mode with Google Sample Test Ad IDs
  const samplePubPrefix = '3940256099942544';
  if (
    !currentConfig.testMode &&
    (currentConfig.appId.includes(samplePubPrefix) ||
      currentConfig.adUnits.android.banner.includes(samplePubPrefix) ||
      currentConfig.adUnits.android.interstitial.includes(samplePubPrefix))
  ) {
    generated.push({
      id: 'alert_cfg_sample_in_prod',
      alertType: 'CONFIG_ERROR',
      severity: 'CRITICAL',
      title: 'Production Mode Active with Sample Test IDs',
      description:
        'Test Mode is OFF, but Ad Units still reference Google Sample ID (3940256099942544). Real revenue will not accrue until production IDs are entered.',
      metricValue: 'Test IDs in Prod',
      thresholdValue: 'Live Publisher IDs',
      affectedScope: 'global',
      status: 'OPEN',
      createdAt: now,
    });
  }

  // Rule 2: Checkout Suppression Disabled
  if (currentConfig.frequencyControl?.suppressOnCheckout === false) {
    generated.push({
      id: 'alert_policy_checkout',
      alertType: 'POLICY_WARNING',
      severity: 'HIGH',
      title: 'Checkout Ad Suppression Disabled',
      description:
        'Suppressing ads on payment/checkout screens is recommended to preserve conversion rates and Google policy compliance.',
      metricValue: 'OFF',
      thresholdValue: 'ON',
      affectedScope: 'checkout',
      status: 'OPEN',
      createdAt: now,
    });
  }

  // Rule 3: Analyze real analytics data for revenue drop / fill rate anomalies
  try {
    const analytics = await fetchAdvancedAdOptimizationAnalytics(7);

    if (analytics.telemetryTotals.fillRatePercent > 0 && analytics.telemetryTotals.fillRatePercent < 85) {
      generated.push({
        id: 'alert_low_fill',
        alertType: 'LOW_FILL_RATE',
        severity: 'HIGH',
        title: 'Low AdMob Match / Fill Rate Detected',
        description: `Overall ad fill rate dropped to ${analytics.telemetryTotals.fillRatePercent.toFixed(1)}% (below 85% threshold). Review floor pricing or fallback ads.`,
        metricValue: `${analytics.telemetryTotals.fillRatePercent.toFixed(1)}%`,
        thresholdValue: '≥ 85%',
        affectedScope: 'global',
        status: 'OPEN',
        createdAt: now,
      });
    }

    const totalFailures =
      analytics.telemetryTotals.failedNoFill +
      analytics.telemetryTotals.failedNetwork +
      analytics.telemetryTotals.failedTimeout;
    const failureRate =
      analytics.telemetryTotals.totalRequests > 0
        ? (totalFailures / analytics.telemetryTotals.totalRequests) * 100
        : 0;

    if (failureRate > 12) {
      generated.push({
        id: 'alert_req_failures',
        alertType: 'REQUEST_FAILURE_SPIKE',
        severity: 'HIGH',
        title: 'Elevated Ad Request Failure Rate',
        description: `${failureRate.toFixed(1)}% of ad requests failed (Timeout / Network / No-Fill). Consider adjusting Ad Request Timeout.`,
        metricValue: `${failureRate.toFixed(1)}%`,
        thresholdValue: '≤ 12%',
        affectedScope: 'network',
        status: 'OPEN',
        createdAt: now,
      });
    }

    if (analytics.forecast.growthTrendPercent < -25) {
      generated.push({
        id: 'alert_rev_drop',
        alertType: 'REVENUE_DROP',
        severity: 'CRITICAL',
        title: 'Sudden AdMob Revenue Decline',
        description: `Estimated ad revenue declined by ${Math.abs(analytics.forecast.growthTrendPercent).toFixed(1)}% compared to the prior period.`,
        metricValue: `${analytics.forecast.growthTrendPercent.toFixed(1)}%`,
        thresholdValue: '> -25%',
        affectedScope: 'revenue',
        status: 'OPEN',
        createdAt: now,
      });
    }
  } catch {}

  // Preserve status of previously acknowledged alerts in memory
  const existingMap = new Map(inMemoryAlerts.map((a) => [a.id, a.status]));
  const merged = generated.map((a) => ({
    ...a,
    status: existingMap.get(a.id) || a.status,
  }));

  inMemoryAlerts = merged;
  return merged;
}

export async function updateSmartAlertStatus(
  alertId: string,
  status: SmartAlertStatus,
  adminEmail: string = 'admin'
): Promise<boolean> {
  const target = inMemoryAlerts.find((a) => a.id === alertId);
  if (target) {
    target.status = status;
    target.acknowledgedBy = adminEmail;
  }

  if (!isTestEnv() && isSupabaseConfigured() && alertId.length === 36) {
    await supabase
      .from('admob_smart_alerts')
      .update({ status, acknowledged_by: adminEmail, updated_at: new Date().toISOString() })
      .eq('id', alertId);
  }
  return true;
}

// ============================================================================
// 6. Telemetry & Advanced Analytics + Revenue Forecasting
// ============================================================================

export async function recordAdTelemetryEvent(
  format: AdFormat,
  screenId: ScreenId | string,
  event: 'request' | 'filled' | 'shown' | 'no_fill' | 'network_error' | 'timeout',
  latencyMs: number = 400
): Promise<void> {
  if (isTestEnv() || !isSupabaseConfigured()) return;
  try {
    await supabase.rpc('record_admob_telemetry_event', {
      p_format: format === 'appOpen' ? 'app_open' : format,
      p_screen_id: screenId,
      p_event: event,
      p_latency_ms: Math.round(latencyMs),
    });
  } catch {}
}

export async function syncOfficialAdMobReport(
  days: number = 7
): Promise<{ success: boolean; importedCount?: number; code?: string; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase offline' };
  }
  try {
    const { data, error } = await supabase.functions.invoke('admob-reporting-sync', {
      body: { action: 'sync_google_admob_api', days },
    });
    if (error) return { success: false, error: error.message };
    return data || { success: false, error: 'Unknown sync response' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Edge function call failed' };
  }
}

export async function importAdMobCsvReport(
  rows: Array<{
    metricDate: string;
    adFormat: string;
    adUnitId?: string;
    screenId?: string;
    impressions: number;
    clicks: number;
    estimatedRevenueUsd: number;
    estimatedRevenueInr?: number;
    matchRate?: number;
    showRate?: number;
  }>
): Promise<{ success: boolean; importedCount?: number; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase offline' };
  }
  try {
    const { data, error } = await supabase.functions.invoke('admob-reporting-sync', {
      body: { action: 'import_admob_csv', rows },
    });
    if (error) return { success: false, error: error.message };
    return data || { success: false, error: 'Import failed' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Import call failed' };
  }
}

export async function fetchAdvancedAdOptimizationAnalytics(
  periodDays: number = 7
): Promise<AdMobAdvancedAnalyticsSummary> {
  const base = await fetchAdMobAnalytics(periodDays);

  let totalRequests = 0;
  let totalFilled = 0;
  let totalShown = 0;
  let failedNoFill = 0;
  let failedNetwork = 0;
  let failedTimeout = 0;
  let avgLatencyMs = 0;

  const placementMap: Record<string, PlacementPerformanceMetric> = {};
  let activeFreeUsers = 0;
  let activePremiumUsers = 0;

  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const fromDate = new Date(Date.now() - periodDays * 86400000).toISOString().split('T')[0];

      const [{ data: telRows }, { data: metricRows }, { count: totalCount }, { count: proCount }] =
        await Promise.all([
          supabase.from('admob_request_telemetry').select('*').gte('metric_date', fromDate),
          supabase.from('admob_daily_metrics').select('*').gte('metric_date', fromDate),
          supabase.from('profiles').select('*', { count: 'exact', head: true }),
          supabase
            .from('profiles')
            .select('*', { count: 'exact', head: true })
            .eq('is_premium', true),
        ]);

      if (telRows && telRows.length > 0) {
        let latSum = 0;
        for (const r of telRows) {
          const reqs = Number(r.requests_count || 0);
          const filled = Number(r.filled_count || 0);
          const shown = Number(r.shown_count || 0);

          totalRequests += reqs;
          totalFilled += filled;
          totalShown += shown;
          failedNoFill += Number(r.failed_no_fill || 0);
          failedNetwork += Number(r.failed_network || 0);
          failedTimeout += Number(r.failed_timeout || 0);
          latSum += Number(r.avg_load_latency_ms || 0);

          const scr = String(r.screen_id || 'all');
          if (!placementMap[scr]) {
            placementMap[scr] = {
              screenId: scr,
              impressions: 0,
              clicks: 0,
              revenueInr: 0,
              ecpmInr: 0,
              fillRatePercent: 0,
              showRatePercent: 0,
            };
          }
          placementMap[scr].fillRatePercent = reqs > 0 ? (filled / reqs) * 100 : 0;
          placementMap[scr].showRatePercent = filled > 0 ? (shown / filled) * 100 : 0;
        }
        avgLatencyMs = Math.round(latSum / telRows.length);
      }

      if (metricRows && metricRows.length > 0) {
        for (const m of metricRows) {
          const scr = String(m.screen_id || 'all');
          const imp = Number(m.impressions || 0);
          const clk = Number(m.clicks || 0);
          const rev = Number(m.estimated_revenue_inr || Number(m.estimated_revenue_usd || 0) * 86.0);

          if (!placementMap[scr]) {
            placementMap[scr] = {
              screenId: scr,
              impressions: 0,
              clicks: 0,
              revenueInr: 0,
              ecpmInr: 0,
              fillRatePercent: Number(m.match_rate || 0),
              showRatePercent: Number(m.show_rate || 0),
            };
          }
          placementMap[scr].impressions += imp;
          placementMap[scr].clicks += clk;
          placementMap[scr].revenueInr += rev;
        }

        for (const key of Object.keys(placementMap)) {
          const item = placementMap[key];
          item.ecpmInr = item.impressions > 0 ? (item.revenueInr / item.impressions) * 1000 : 0;
        }
      }

      if (totalCount !== null) {
        activePremiumUsers = proCount || 0;
        activeFreeUsers = Math.max(0, totalCount - activePremiumUsers);
      }
    } catch {}
  }

  const fillRatePercent = totalRequests > 0 ? (totalFilled / totalRequests) * 100 : base.avgMatchRate;
  const showRatePercent = totalFilled > 0 ? (totalShown / totalFilled) * 100 : base.avgShowRate;
  const totalUsers = activeFreeUsers + activePremiumUsers;
  const freeRatioPercent = totalUsers > 0 ? (activeFreeUsers / totalUsers) * 100 : 0;
  const estimatedArpuFreeInr =
    activeFreeUsers > 0 ? base.totalEstimatedRevenueInr / activeFreeUsers : 0;

  // Compute real trend growth from daily rows (0% if insufficient data)
  const trend = base.dailyTrend;
  let growthTrendPercent = 0;
  if (trend.length >= 4) {
    const mid = Math.floor(trend.length / 2);
    const firstHalfAvg =
      trend.slice(0, mid).reduce((acc, d) => acc + d.revenueInr, 0) / mid;
    const secondHalfAvg =
      trend.slice(mid).reduce((acc, d) => acc + d.revenueInr, 0) /
      (trend.length - mid);
    if (firstHalfAvg > 0) {
      growthTrendPercent = ((secondHalfAvg - firstHalfAvg) / firstHalfAvg) * 100;
    }
  }

  const dailyAvgInr = base.totalEstimatedRevenueInr / Math.max(1, periodDays);
  const clampedFactor = Math.max(0.75, Math.min(1.25, 1 + growthTrendPercent / 200));

  return {
    ...base,
    placementBreakdown: Object.values(placementMap),
    telemetryTotals: {
      totalRequests,
      totalFilled,
      totalShown,
      failedNoFill,
      failedNetwork,
      failedTimeout,
      avgLatencyMs,
      fillRatePercent,
      showRatePercent,
    },
    userDistribution: {
      activeFreeUsers,
      activePremiumUsers,
      freeRatioPercent,
      estimatedArpuFreeInr,
    },
    forecast: {
      next7DaysEstimatedInr: dailyAvgInr * 7 * clampedFactor,
      next30DaysEstimatedInr: dailyAvgInr * 30 * clampedFactor,
      growthTrendPercent,
      methodologyLabel:
        base.totalImpressions > 0
          ? '7-Day Moving Average Forecast (Estimated Only)'
          : 'Awaiting Real AdMob Report Data (Sync API or Upload Console CSV)',
    },
  };
}
