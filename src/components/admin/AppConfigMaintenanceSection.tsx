import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Rocket,
  Save,
  Eye,
  ShieldAlert,
  Sparkles,
  Link as LinkIcon,
  CheckCircle2,
} from 'lucide-react';
import { appConfigService, GlobalAppConfig, VersionControlConfig } from '../../utils/appConfigService';
import { triggerAdminToast } from '../../utils/adminToast';
import { CURRENT_APP_VERSION, checkAppUpdateStatus, compareSemver, validateVersionControl } from '../../utils/versionUtils';
import { AppUpdateModal } from '../AppUpdateModal';

export const AppConfigMaintenanceSection: React.FC = () => {
  const [config, setConfig] = useState<GlobalAppConfig>(() => appConfigService.getConfig());
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    const unsub = appConfigService.subscribe(setConfig);
    appConfigService.fetchFromCloud().then(setConfig).catch(() => {});
    return unsub;
  }, []);

  const vc: VersionControlConfig = config.versionControl || {
    latestVersion: CURRENT_APP_VERSION,
    minSupportedVersion: '1.0.50',
    forceUpdate: false,
    downloadUrl: 'https://play.google.com/store/apps/details?id=com.rajexam.prep',
    releaseNotes: '• Latest exam papers & speed optimizations\n• Offline stability and crash safeguards',
    title: 'New Update Available!',
    message: 'A newer, faster version of DishaPYQ is available with latest exam papers and speed optimizations.',
  };

  const updateVersionControl = (partial: Partial<VersionControlConfig>) => {
    setConfig((prev) => ({
      ...prev,
      versionControl: {
        ...vc,
        ...partial,
      },
    }));
  };

  const handleSave = async () => {
    const vcWarning = validateVersionControl(config.versionControl);
    if (vcWarning) {
      triggerAdminToast(vcWarning, 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await appConfigService.updateConfigAsync(config);
      if (res.ok) {
        triggerAdminToast('Version policy saved & synced to cloud!', 'success');
      } else {
        triggerAdminToast(`Saved locally only — cloud sync failed: ${res.error || 'Unknown error'}`, 'error');
      }
    } catch {
      triggerAdminToast('Failed to save version policy.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const nextPatchVersion = React.useMemo(() => {
    const parts = (CURRENT_APP_VERSION || '1.0.159').split('.').map((n) => parseInt(n, 10) || 0);
    while (parts.length < 3) parts.push(0);
    parts[2] += 1;
    return parts.join('.');
  }, []);

  const isForceLockIneffectiveForCurrent =
    vc.forceUpdate &&
    compareSemver(vc.latestVersion, CURRENT_APP_VERSION) <= 0 &&
    compareSemver(CURRENT_APP_VERSION, vc.minSupportedVersion) >= 0;

  const previewUpdateResult = checkAppUpdateStatus(CURRENT_APP_VERSION, {
    ...config,
    versionControl: vc,
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-4"
    >
      {/* Minimalist Header */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
            <Rocket className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight">
                App Version Control
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono text-[11px] font-bold">
                v{CURRENT_APP_VERSION}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Manage Play Store / APK version gates and release notes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setShowPreview(true)}
            className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
            <span>Preview</span>
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={handleSave}
            disabled={saving}
            className="h-9 px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-disha-purple/25 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save'}</span>
          </motion.button>
        </div>
      </div>

      {/* Warning when Force Lock is ON but Latest Version <= Running App Version */}
      {isForceLockIneffectiveForCurrent && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-[20px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-black">
                Force Update will NOT trigger for users on v{CURRENT_APP_VERSION}
              </p>
              <p className="text-[11px] opacity-85 mt-0.5">
                Latest Version (v{vc.latestVersion}) must be higher than v{CURRENT_APP_VERSION} (or Minimum Supported must be higher than v{CURRENT_APP_VERSION}) for the update lock to reach users.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateVersionControl({ latestVersion: nextPatchVersion })}
            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-black whitespace-nowrap cursor-pointer self-end sm:self-center"
          >
            Set Latest to v{nextPatchVersion}
          </button>
        </div>
      )}

      {/* 3-Column Version & Mode Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
            Latest Version
          </label>
          <input
            type="text"
            value={vc.latestVersion}
            onChange={(e) => updateVersionControl({ latestVersion: e.target.value.trim() })}
            placeholder="1.0.102"
            className="disha-input-field w-full font-mono font-bold text-xs"
          />
          <p className="text-[11px] text-slate-400">Newest release on Store</p>
        </div>

        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
            Minimum Supported
          </label>
          <input
            type="text"
            value={vc.minSupportedVersion}
            onChange={(e) => updateVersionControl({ minSupportedVersion: e.target.value.trim() })}
            placeholder="1.0.50"
            className="disha-input-field w-full font-mono font-bold text-xs"
          />
          <p className="text-[11px] text-slate-400">Older versions are blocked</p>
        </div>

        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Update Mode
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                vc.forceUpdate
                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {vc.forceUpdate ? (
                <>
                  <ShieldAlert className="w-3 h-3" />
                  Force Lock
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3 h-3" />
                  Soft Prompt
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-ink-900">
            <button
              type="button"
              onClick={() => updateVersionControl({ forceUpdate: false })}
              className={`py-1.5 rounded-lg text-[11px] font-bold transition-ui cursor-pointer ${
                !vc.forceUpdate
                  ? 'bg-white dark:bg-ink-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Soft Update
            </button>
            <button
              type="button"
              onClick={() => updateVersionControl({ forceUpdate: true })}
              className={`py-1.5 rounded-lg text-[11px] font-bold transition-ui cursor-pointer ${
                vc.forceUpdate
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Force Lock
            </button>
          </div>
        </div>
      </div>

      {/* Update Details Card */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <LinkIcon className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
              <span>Play Store / APK URL</span>
            </label>
            <input
              type="url"
              value={vc.downloadUrl}
              onChange={(e) => updateVersionControl({ downloadUrl: e.target.value.trim() })}
              placeholder="https://play.google.com/store/apps/details?id=com.rajexam.prep"
              className="disha-input-field w-full text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
              <span>Update Modal Title</span>
            </label>
            <input
              type="text"
              value={vc.title}
              onChange={(e) => updateVersionControl({ title: e.target.value })}
              placeholder="New Update Available!"
              className="disha-input-field w-full text-xs"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
            Announcement Message
          </label>
          <input
            type="text"
            value={vc.message}
            onChange={(e) => updateVersionControl({ message: e.target.value })}
            placeholder="A newer, faster version of DishaPYQ is available..."
            className="disha-input-field w-full text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Release Notes
            </label>
            <span className="text-[11px] text-slate-400">One bullet per line</span>
          </div>
          <textarea
            rows={4}
            value={vc.releaseNotes}
            onChange={(e) => updateVersionControl({ releaseNotes: e.target.value })}
            placeholder="• Latest exam papers&#10;• Faster performance & stability"
            className="disha-input-field w-full text-xs font-hindi leading-relaxed"
          />
        </div>
      </div>

      {/* Preview Modal */}
      {showPreview && (
        <AppUpdateModal
          isOpen={showPreview}
          updateInfo={previewUpdateResult}
          onDismiss={() => setShowPreview(false)}
          isPreview={true}
        />
      )}
    </motion.div>
  );
};
