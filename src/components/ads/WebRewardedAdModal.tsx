import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Gift, X, CheckCircle2, Clock } from 'lucide-react';
import { registerWebRewardedHandler, type RewardType } from '../../utils/admobService';
import { triggerHaptic } from '../../utils/audioFeedback';
import { isVipProgramEnabled } from '../../services/payment/premiumConfigService';

const WEB_REWARD_SECONDS = 10;

const STUDY_TIPS = [
  'Roz 20 PYQs solve karke Mistake Bank revise karne se score sabse tezi se badhta hai.',
  'Option E (5th option) wale questions me blank chhodne par penalty se bachna zaroori hai.',
  'Video Notes ko PDF me save karke exam se 1 din pehle quick revision karo.',
  'Har mock test ke baad weak chapters par 10-question focused quiz lagao.',
];

interface PendingWebReward {
  rewardType: RewardType;
  rewardAmount: number;
  label: string;
  resolve: (completed: boolean) => void;
}

/**
 * Browser / PWA rewarded countdown modal.
 * Native Android/iOS builds always use real Google AdMob Rewarded Video Ads.
 */
export const WebRewardedAdModal: React.FC = () => {
  const [pending, setPending] = useState<PendingWebReward | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(WEB_REWARD_SECONDS);
  const [tipIdx, setTipIdx] = useState(0);
  const pendingRef = useRef<PendingWebReward | null>(null);
  pendingRef.current = pending;

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    registerWebRewardedHandler((req) => {
      return new Promise<boolean>((resolve) => {
        if (pendingRef.current) {
          pendingRef.current.resolve(false);
        }
        setTipIdx(Math.floor(Math.random() * STUDY_TIPS.length));
        setSecondsLeft(WEB_REWARD_SECONDS);
        setPending({ ...req, resolve });
      });
    });
    return () => {
      registerWebRewardedHandler(null);
      if (pendingRef.current) {
        pendingRef.current.resolve(false);
        pendingRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!pending) return;
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [pending, secondsLeft]);

  useEffect(() => {
    if (!pending) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        pending.resolve(false);
        setPending(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pending]);

  if (!pending) return null;

  const isDone = secondsLeft <= 0;
  const progressPct = Math.round(((WEB_REWARD_SECONDS - secondsLeft) / WEB_REWARD_SECONDS) * 100);

  const handleCancel = () => {
    triggerHaptic('light');
    pending.resolve(false);
    setPending(null);
  };

  const handleClaim = () => {
    if (!isDone) return;
    triggerHaptic('success');
    pending.resolve(true);
    setPending(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="web-rewarded-modal-title"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 shadow-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Gift className="h-5 w-5" />
            </span>
            <div>
              <h3
                id="web-rewarded-modal-title"
                className="text-sm font-bold text-slate-900 dark:text-white leading-tight"
              >
                {pending.label}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Web Sponsor Break · Free Reward
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Cancel reward"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-ink-700 dark:text-slate-300 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-disha-purple/8 dark:bg-disha-purple/15 border border-disha-purple/20 p-4 space-y-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/80 dark:bg-ink-800 px-2.5 py-0.5 text-xs font-semibold text-disha-purple-deep dark:text-disha-purple-light">
            <Gift className="h-3.5 w-3.5" /> Quick Exam Tip
          </span>
          <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 leading-relaxed">
            {STUDY_TIPS[tipIdx]}
          </p>
          {isVipProgramEnabled() && (
            <button
              type="button"
              onClick={() => {
                handleCancel();
                window.dispatchEvent(new CustomEvent('open_premium_modal', { detail: { trigger: 'web_rewarded' } }));
              }}
              className="text-xs font-semibold text-disha-purple dark:text-disha-purple-light hover:underline cursor-pointer"
            >
              Skip breaks with Disha VIP (Ad-Free) →
            </button>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              {isDone ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-700 dark:text-emerald-400">Reward ready!</span>
                </>
              ) : (
                <>
                  <Clock className="h-4 w-4 text-amber-500" />
                  <span>Wait {secondsLeft}s to unlock reward…</span>
                </>
              )}
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-ink-700">
            <div
              className={`h-full w-full origin-left rounded-full transition-transform duration-700 ease-linear ${
                isDone ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, progressPct / 100))})` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCancel}
            className="min-h-[44px] flex-1 rounded-xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!isDone}
            onClick={handleClaim}
            className="min-h-[44px] flex-[1.6] rounded-xl bg-disha-purple hover:bg-disha-purple-deep disabled:opacity-50 text-xs font-bold text-white cursor-pointer transition-ui"
          >
            {isDone ? `Claim ${pending.label}` : `Wait (${secondsLeft}s)`}
          </button>
        </div>

        <p className="text-xs text-center text-slate-400 dark:text-slate-500">
          Native Google AdMob video ads run inside the DishaPYQ Android app.
        </p>
      </div>
    </div>
  );
};
