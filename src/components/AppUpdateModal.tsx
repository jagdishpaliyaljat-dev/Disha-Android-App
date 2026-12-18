import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Rocket,
  ShieldAlert,
  ArrowRight,
  Download,
  Sparkles,
  Check,
  X,
  ExternalLink,
} from 'lucide-react';
import { UpdateCheckResult } from '../utils/versionUtils';

interface AppUpdateModalProps {
  updateInfo: UpdateCheckResult;
  isOpen: boolean;
  onDismiss?: () => void;
  isPreview?: boolean;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  updateInfo,
  isOpen,
  onDismiss,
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
    const url =
      updateInfo.downloadUrl ||
      'https://play.google.com/store/apps/details?id=com.rajexam.prep';
    try {
      if ((window as any).Capacitor?.isNativePlatform?.()) {
        const { Browser } = await import('@capacitor/browser');
        await Browser.open({ url });
        return;
      }
      if (url.startsWith(window.location.origin) || url.includes('dishapyq.online')) {
        window.location.reload();
        return;
      }
    } catch {}
    window.open(url, '_blank', 'noopener,noreferrer');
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
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-xl"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 360 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[400px] rounded-[28px] bg-gradient-to-b from-[#1F1735] via-[#150F25] to-[#0E0A19] border border-white/15 shadow-[0_24px_80px_-12px_rgba(112,69,216,0.45)] overflow-hidden text-center"
          >
            {/* Top Luminous Edge & Ambient Glows */}
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent pointer-events-none" />
            <div
              className={`absolute -top-20 left-1/2 -translate-x-1/2 w-56 h-56 rounded-full blur-3xl pointer-events-none ${
                isHardLock ? 'bg-amber-500/20' : 'bg-disha-purple/30'
              }`}
            />
            <div className="absolute -bottom-24 -right-12 w-48 h-48 rounded-full bg-fuchsia-600/15 blur-3xl pointer-events-none" />

            {/* Dismiss Button (Soft Update or Admin Preview only) */}
            {canDismiss && onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Close update dialog"
                className="absolute top-3 right-3 z-10 w-12 h-12 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            <div className="relative p-6 sm:p-7">
              {/* Status Pill */}
              <div className="mb-5 flex justify-center">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold uppercase tracking-[0.14em] border ${
                    isHardLock
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                      : 'bg-disha-purple/20 text-purple-200 border-disha-purple/40'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isHardLock ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'
                    }`}
                  />
                  {isHardLock ? 'Mandatory Update' : 'New Release'}
                </span>
              </div>

              {/* Hero Squircle Emblem */}
              <div className="relative mx-auto mb-4 w-16 h-16 rounded-2xl bg-gradient-to-br from-[#8B5CF6] via-disha-purple to-amber-400 p-[1.5px] shadow-lg shadow-disha-purple/30">
                <div className="w-full h-full rounded-[14.5px] bg-[#161026] flex items-center justify-center">
                  {isHardLock ? (
                    <ShieldAlert className="w-8 h-8 text-amber-400" />
                  ) : (
                    <Rocket className="w-8 h-8 text-purple-300" />
                  )}
                </div>
              </div>

              {/* Version Comparison Pill */}
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 text-[12px] tabular-nums font-bold mb-4">
                <span className="text-slate-400">v{updateInfo.currentVersion}</span>
                <ArrowRight className="w-3 h-3 text-slate-500" />
                <span
                  className={`font-semibold ${
                    isHardLock ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  v{updateInfo.latestVersion}
                </span>
              </div>

              {/* Title & Subtitle */}
              <h2 className="text-xl font-bold text-white tracking-tight leading-snug mb-2">
                {updateInfo.title ||
                  (isHardLock ? 'Critical Update Required' : 'New Update Available!')}
              </h2>
              <p className="text-[13px] text-slate-300/90 leading-relaxed mb-5">
                {updateInfo.message}
              </p>

              {/* Release Notes Card */}
              {updateInfo.releaseNotes && updateInfo.releaseNotes.length > 0 && (
                <div className="mb-6 p-4 rounded-[20px] bg-white/[0.04] border border-white/10 text-left">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-amber-300/90 uppercase tracking-[0.12em] mb-2.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>What&apos;s New</span>
                  </div>
                  <ul className="space-y-2 max-h-36 overflow-y-auto pr-1">
                    {updateInfo.releaseNotes.map((note, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 text-xs text-slate-200/95 leading-snug"
                      >
                        <span className="w-4 h-4 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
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
                  className={`w-full py-3.5 px-5 rounded-[14px] font-semibold text-sm tracking-wide flex items-center justify-center gap-2 transition-[background-color,filter,transform] cursor-pointer shadow-lg ${
                    isHardLock
                      ? 'bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 shadow-amber-500/25'
                      : 'bg-gradient-to-r from-[#8B5CF6] via-disha-purple to-disha-purple-deep hover:from-[#9D74F7] hover:to-[#6D41D8] text-white shadow-disha-purple/35'
                  }`}
                >
                  <Download className="w-4 h-4 stroke-[2.5]" />
                  <span>Update Now</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-75" />
                </motion.button>

                {canDismiss && onDismiss && (
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="w-full min-h-[48px] py-3 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-white/[0.04] transition-colors cursor-pointer"
                  >
                    Remind Me Later
                  </button>
                )}
              </div>

              {isPreview && (
                <div className="mt-4 pt-3 border-t border-white/10 text-[12px] tabular-nums text-amber-300/80">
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
