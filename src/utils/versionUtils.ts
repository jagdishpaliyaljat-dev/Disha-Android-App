/**
 * Version Utilities & Semantic Version Comparison for DishaPYQ
 */

import { GlobalAppConfig } from './appConfigService';
import packageJson from '../../package.json';

export const CURRENT_APP_VERSION: string = packageJson.version || '1.0.140';

/**
 * Compares two semantic version strings (e.g. '1.0.52' vs '1.0.51').
 * Returns:
 *   1 if v1 > v2
 *  -1 if v1 < v2
 *   0 if v1 === v2
 */
export function compareSemver(v1: string, v2: string): number {
  const clean1 = (v1 || '0.0.0').trim().replace(/^v/i, '');
  const clean2 = (v2 || '0.0.0').trim().replace(/^v/i, '');

  const parts1 = clean1.split('.').map((p) => parseInt(p, 10) || 0);
  const parts2 = clean2.split('.').map((p) => parseInt(p, 10) || 0);

  const maxLen = Math.max(parts1.length, parts2.length);
  for (let i = 0; i < maxLen; i++) {
    const num1 = parts1[i] ?? 0;
    const num2 = parts2[i] ?? 0;
    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }

  return 0;
}

export type UpdateCheckResult = {
  status: 'UP_TO_DATE' | 'UPDATE_AVAILABLE' | 'FORCE_UPDATE_REQUIRED';
  currentVersion: string;
  latestVersion: string;
  minSupportedVersion: string;
  isHardLock: boolean;
  downloadUrl: string;
  title: string;
  message: string;
  releaseNotes: string[];
};

export interface CenterVersionConfig {
  latestVersion?: string;
  minSupportedVersion?: string;
  forceUpdate?: boolean;
  downloadUrl?: string;
  storeUrl?: string;
  updateTitle?: string;
  title?: string;
  updateMessage?: string;
  message?: string;
  releaseNotes?: string;
}

/**
 * Determines whether the current running app version is outdated,
 * and if so, whether a soft or hard (forced) update is required.
 */
export function checkAppUpdateStatus(
  currentVersion: string = CURRENT_APP_VERSION,
  config?: GlobalAppConfig,
  platform: 'android' | 'web' = (typeof window !== 'undefined' && (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() ? 'android' : 'web'),
  centerVersions?: { android?: CenterVersionConfig; web?: CenterVersionConfig }
): UpdateCheckResult {
  const platformVc = centerVersions?.[platform];
  const fallbackVc = config?.versionControl;

  const latestVersion =
    platformVc?.latestVersion ||
    fallbackVc?.latestVersion ||
    config?.version ||
    CURRENT_APP_VERSION;
  const minSupportedVersion =
    platformVc?.minSupportedVersion ||
    fallbackVc?.minSupportedVersion ||
    config?.minSupportedVersion ||
    '1.0.0';
  const forceUpdateGlobal = Boolean(platformVc?.forceUpdate ?? fallbackVc?.forceUpdate ?? false);
  const downloadUrl =
    platformVc?.downloadUrl ||
    platformVc?.storeUrl ||
    fallbackVc?.downloadUrl ||
    config?.forceUpdateUrl ||
    'https://play.google.com/store/apps/details?id=com.rajexam.prep';
  const title =
    platformVc?.updateTitle ||
    platformVc?.title ||
    fallbackVc?.title ||
    'New Update Available!';
  const message =
    platformVc?.updateMessage ||
    platformVc?.message ||
    fallbackVc?.message ||
    'A newer version of DishaPYQ is available with new exam features and bug fixes.';
  // Format release notes into array
  const rawNotes = platformVc?.releaseNotes || fallbackVc?.releaseNotes || '';
  const releaseNotes = rawNotes
    ? rawNotes.split('\n').map((n) => n.trim().replace(/^[-•*]\s*/, '')).filter(Boolean)
    : [
        'Enhanced English vocabulary pronunciation',
        'Performance & offline stability improvements',
        'Updated PYQ questions and answer keys',
      ];

  // Hard update check 1: Below minimum supported version
  const belowMin = compareSemver(currentVersion, minSupportedVersion) < 0;

  // Hard update check 2: Global force update is enabled and below latest
  const belowLatest = compareSemver(currentVersion, latestVersion) < 0;
  const isHardLock = belowMin || (forceUpdateGlobal && belowLatest);

  if (isHardLock) {
    return {
      status: 'FORCE_UPDATE_REQUIRED',
      currentVersion,
      latestVersion,
      minSupportedVersion,
      isHardLock: true,
      downloadUrl,
      title: platformVc?.updateTitle || platformVc?.title || fallbackVc?.title || 'Critical Update Required',
      message: platformVc?.updateMessage || platformVc?.message || fallbackVc?.message || 'Your current app version is deprecated. Please update to continue practicing.',
      releaseNotes,
    };
  }

  if (belowLatest) {
    return {
      status: 'UPDATE_AVAILABLE',
      currentVersion,
      latestVersion,
      minSupportedVersion,
      isHardLock: false,
      downloadUrl,
      title,
      message,
      releaseNotes,
    };
  }

  return {
    status: 'UP_TO_DATE',
    currentVersion,
    latestVersion,
    minSupportedVersion,
    isHardLock: false,
    downloadUrl,
    title,
    message,
    releaseNotes,
  };
}

/**
 * Guardrail for admin force-update publishing: catches the two dangerous
 * misconfigurations before they reach students -
 * 1) forceUpdate on but latestVersion not newer than the running app
 *    (nobody gets prompted; a stale config silently no-ops), and
 * 2) minSupportedVersion above the current app version
 *    (everyone hard-locked, even after updating from the store).
 * Returns a human-readable warning, or null when the config is safe.
 */
export function validateVersionControl(
  vc?: { latestVersion?: string; minSupportedVersion?: string; forceUpdate?: boolean } | null,
  currentVersion: string = CURRENT_APP_VERSION
): string | null {
  if (!vc) return null;
  if (vc.minSupportedVersion && compareSemver(vc.minSupportedVersion, currentVersion) > 0) {
    return `Minimum supported version (${vc.minSupportedVersion}) is above the current app version (${currentVersion}) - publishing this would hard-lock every user.`;
  }
  if (vc.latestVersion && vc.minSupportedVersion && compareSemver(vc.minSupportedVersion, vc.latestVersion) > 0) {
    return `Minimum supported version (${vc.minSupportedVersion}) is higher than latest version (${vc.latestVersion}) - users could stay locked even after updating.`;
  }
  if (vc.forceUpdate && vc.latestVersion && compareSemver(vc.latestVersion, currentVersion) < 0) {
    return `Latest version (${vc.latestVersion}) is below the current app version (${currentVersion}) - force update would not reach anyone. Publish a newer store release first.`;
  }
  return null;
}

/**
 * Non-blocking informational notice for admin force-update UI:
 * highlights when forceUpdate is ON and latestVersion equals the running build
 * (older users get forced, while devices already on currentVersion see no popup).
 */
export function getVersionControlNotice(
  vc?: { latestVersion?: string; minSupportedVersion?: string; forceUpdate?: boolean } | null,
  currentVersion: string = CURRENT_APP_VERSION
): string | null {
  if (!vc) return null;
  if (vc.forceUpdate && vc.latestVersion && compareSemver(vc.latestVersion, currentVersion) === 0) {
    return `Force update is ON for v${vc.latestVersion} (same as current build v${currentVersion}). Devices already on v${currentVersion} won't see a popup — only older versions (< v${vc.latestVersion}) will be forced to update.`;
  }
  return null;
}
