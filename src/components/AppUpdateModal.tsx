import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShieldAlert,
  ShieldCheck,
  ArrowRight,
  Check,
  X,
  ExternalLink,
} from 'lucide-react';
import { UpdateCheckResult } from '../utils/versionUtils';
import { AppIcon } from './ui/AppIcon';

interface AppUpdateModalProps {
  updateInfo: UpdateCheckResult;
  isOpen: boolean;
  onDismiss?: () => void;
  onOpenAdmin?: () => void;
  isPreview?: boolean;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  updateInfo,
  isOpen,
  onDismiss,
  onOpenAdmin,
  isPreview = false,
}) => {
  const isHardLock = updateInfo.isHardLock && !isPreview;
  const canDismiss = (!isHardLock || isPreview) && Boolean(onDismiss);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (canDismiss && onDismiss) {
          onDismiss();
        } else {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isOpen, canDismiss, onDismiss]);

  const handleUpdateClick = async () => {
    if (typeof window === 'undefined') return;
    const fallbackUrl = 'https://play.google.com/store/apps/details?id=com.rajexam.prep';
    const rawUrl = updateInfo.downloadUrl || fallbackUrl;
    let safeUrl = fallbackUrl;
    let isSelfHost = false;
    try {
      const parsed = new URL(rawUrl, window.location.origin);
      if (parsed.protocol === 'https:' || parsed.origin === window.location.origin) {
        safeUrl = parsed.href;
        const host = parsed.hostname.toLowerCase();
        isSelfHost =
          parsed.origin === window.location.origin ||
          host === 'dishapyq.online' ||
          host.endsWith('.dishapyq.online');
      }
    } catch {
      safeUrl = fallbackUrl;
    }
    try {
      if ((window as any).Capacitor?.isNativePlatform?.()) {
        const { Browser } = await import('@capacitor/browser');
        await Browser.open({ url: safeUrl });
        return;
      }
      if (isSelfHost) {
        window.location.reload();
        return;
      }
    } catch {}
    window.open(safeUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => {
            if (canDismiss && onDismiss) onDismiss();
          }}
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-slate-950/60 md:backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[400px] rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-pop overflow-hidden text-center"
          >
            {/* Dismiss Button (Soft Update or Admin Preview only) */}
            {canDismiss && onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Close update dialog"
                className="absolute top-3 right-3 z-10 w-11 h-11 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-ink-700 dark:hover:bg-ink-600 text-slate-600 dark:text-slate-200 flex items-center justify-center transition-ui cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            <div className="relative p-6 sm:p-7">
              {/* Status Pill */}
              <div className="mb-4 flex justify-center">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                    isHardLock
                      ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/50'
                      : 'bg-disha-purple/10 text-disha-purple-deep border-disha-purple/20 dark:bg-disha-purple/20 dark:text-purple-200 dark:border-disha-purple/35'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isHardLock ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                  />
                  {isHardLock ? 'Mandatory update' : 'New release'}
                </span>
              </div>

              {/* Hero Icon Container */}
              <div
                className={`mx-auto mb-4 w-14 h-14 rounded-2xl flex items-center justify-center border ${
                  isHardLock
                    ? 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/40 dark:border-amber-800/40 dark:text-amber-300'
                    : 'bg-disha-purple/10 border-disha-purple/20 text-disha-purple dark:bg-disha-purple/20 dark:border-disha-purple/35 dark:text-purple-200'
                }`}
              >
                {isHardLock ? (
                  <ShieldAlert className="w-7 h-7" />
                ) : (
                  <AppIcon name="update-rocket" size={32} />
                )}
              </div>

              {/* Version Comparison Pill */}
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-ink-900 text-xs tabular-nums font-semibold mb-4">
                <span className="text-slate-600 dark:text-slate-300">v{updateInfo.currentVersion}</span>
                <ArrowRight className="w-3 h-3 text-slate-400" />
                <span
                  className={
                    isHardLock ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'
                  }
                >
                  v{updateInfo.latestVersion}
                </span>
              </div>

              {/* Title & Subtitle */}
              <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight leading-snug mb-2">
                {updateInfo.title ||
                  (isHardLock ? 'Critical Update Required' : 'New Update Available')}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
                {updateInfo.message}
              </p>

              {/* Release Notes Panel (flat inset) */}
              {updateInfo.releaseNotes && updateInfo.releaseNotes.length > 0 && (
                <div className="mb-5 p-4 rounded-xl bg-slate-50 dark:bg-ink-900/70 text-left">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
                    <AppIcon name="star-badge" size={16} />
                    <span>What&apos;s new</span>
                  </div>
                  <ul className="space-y-2 max-h-36 overflow-y-auto pr-1">
                    {updateInfo.releaseNotes.map((note, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200 leading-snug"
                      >
                        <span className="w-4 h-4 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={handleUpdateClick}
                  className={`w-full min-h-[44px] py-3 px-5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-ui cursor-pointer shadow-xs ${
                    isHardLock
                      ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                      : 'bg-disha-purple hover:bg-disha-purple-deep text-white'
                  }`}
                >
                  <AppIcon name="play-store" size={18} />
                  <span>Update Now</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                </motion.button>

                {canDismiss && onDismiss && (
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="w-full min-h-[44px] py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-ink-700 transition-ui cursor-pointer"
                  >
                    Remind Me Later
                  </button>
                )}

                {isHardLock && onOpenAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="w-full min-h-[44px] py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-ink-700 border border-slate-200 dark:border-ink-600 flex items-center justify-center gap-1.5 transition-ui cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Open Admin Panel</span>
                  </button>
                )}
              </div>

              {isPreview && (
                <div className="mt-4 pt-3 border-t border-slate-200 dark:border-ink-600 text-xs tabular-nums text-amber-700 dark:text-amber-300">
                  Admin Preview Mode
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default AppUpdateModal;
