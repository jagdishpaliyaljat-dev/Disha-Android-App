import React, { useEffect, useRef } from 'react';
import { AppIcon } from "../ui/AppIcon";
import { CheckCheck, X, AlertCircle, Award, ExternalLink, BadgeCheck, Clock3, ArrowRight } from 'lucide-react';
import { AppNotification, ActiveTab } from '../../types';
import { markDirectNotificationAsRead } from '../../utils/directNotificationService';
import { openExternalNotificationLink } from '../../utils/notificationsStorage';
import { classifyExternalUrl } from '../../utils/externalLink';

import {
  getNotificationDestinationLabel,
  resolveNotificationActionKey,
} from '../../utils/notificationDestinations';

interface DirectNotificationAlertModalProps {
  notification: AppNotification | null;
  onDismiss: () => void;
  onMarkAsRead: (id: string) => void;
  onNavigateTab?: (tab: ActiveTab) => void;
  onOpenTarget?: (target: string) => void;
}

function formatRelativeTime(iso?: string): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffMs = Date.now() - ts;
  if (diffMs < 60_000) return 'अभी-अभी';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins} मिनट पहले`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} घंटे पहले`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'कल';
  if (days < 7) return `${days} दिन पहले`;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/**
 * Premium direct-alert card shown when Admin sends a notification to this
 * student. Tapping anywhere on the card (or the single primary button) is the
 * "read" gesture: it flips is_read/read_at in Supabase so Admin sees ✓✓ Seen.
 * Closing via X / backdrop / Escape / "बाद में" only dismisses — the card stays
 * unread in the Notifications list and Admin still sees "Sent".
 */
export const DirectNotificationAlertModal: React.FC<DirectNotificationAlertModalProps> = ({
  notification,
  onDismiss,
  onMarkAsRead,
  onNavigateTab,
  onOpenTarget,
}) => {
  const busyRef = useRef(false);
  const primaryButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!notification) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    primaryButtonRef.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [notification, onDismiss]);

  if (!notification) return null;

  const isUrgent = notification.category === 'exam' || (notification.priority as any) === 'urgent';
  const isHigh = notification.priority === 'high';
  const title = notification.title || notification.hindiTitle || 'New Notice';
  const message = notification.message || notification.hindiMessage || '';
  const relativeTime = formatRelativeTime(notification.timestamp);
  const destinationKey = resolveNotificationActionKey(notification.actionType, notification.actionData);
  const rawExternalCandidate =
    notification.actionData?.url ||
    notification.actionData?.target ||
    notification.actionData?.tab;
  const externalUrl =
    typeof rawExternalCandidate === 'string'
      ? classifyExternalUrl(rawExternalCandidate)?.url || null
      : null;
  const canNavigateDestination = Boolean(
    !externalUrl &&
      destinationKey &&
      ((onOpenTarget) || (notification.actionData?.tab && onNavigateTab))
  );

  const markReadNow = async () => {
    onMarkAsRead(notification.id);
    try {
      await markDirectNotificationAsRead(notification.id);
    } catch {}
  };

  const handlePrimary = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      if (externalUrl) {
        // Trigger external navigation synchronously inside the tap gesture so Web
        // popup blockers do not swallow it and Android opens Telegram immediately.
        void openExternalNotificationLink(externalUrl);
        await markReadNow();
        onDismiss();
        return;
      }
      if (canNavigateDestination && destinationKey) {
        await markReadNow();
        onDismiss();
        if (onOpenTarget) {
          onOpenTarget(destinationKey);
        } else if (notification.actionData?.tab && onNavigateTab) {
          onNavigateTab(notification.actionData.tab as ActiveTab);
        }
        return;
      }
      await markReadNow();
      onDismiss();
    } finally {
      busyRef.current = false;
    }
  };

  const renderIcon = () => {
    if (isUrgent) {
      return <AlertCircle className="w-6 h-6 text-rose-500 dark:text-rose-400" />;
    }
    if (isHigh) {
      return <Award className="w-6 h-6 text-amber-500 dark:text-amber-400" />;
    }
    return <AppIcon name="notifications" size={24} />;
  };

  const priorityPill = isUrgent
    ? 'ज़रूरी • Urgent'
    : isHigh
      ? 'Priority सूचना'
      : null;

  const primaryLabel = externalUrl
    ? 'Link खोलें'
    : canNavigateDestination
      ? 'Section खोलें'
      : 'ठीक है, समझ गया';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 md:backdrop-blur-xs animate-in fade-in duration-200 motion-reduce:animate-none sm:items-center sm:p-4"
      onClick={onDismiss}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="direct-notif-title"
        aria-describedby={message ? 'direct-notif-message' : undefined}
        onClick={(e) => {
          e.stopPropagation();
          void handlePrimary();
        }}
        className="relative flex max-h-[92dvh] w-full cursor-pointer flex-col overflow-hidden rounded-t-[28px] border border-disha-purple/20 bg-white/95 shadow-[0_24px_60px_-12px_rgba(112,69,216,0.35)] md:backdrop-blur-xs animate-in slide-in-from-bottom-6 duration-300 motion-reduce:animate-none dark:border-ink-600 dark:bg-ink-800/95 dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] sm:max-w-[440px] sm:rounded-[24px] sm:animate-in sm:zoom-in-95 sm:slide-in-from-bottom-0 sm:duration-200"
      >
        {/* Top Brand Gradient Accent Bar */}
        <div
          className={`h-1.5 w-full shrink-0 ${
            isUrgent
              ? 'bg-gradient-to-r from-rose-500 via-disha-purple to-amber-500'
              : 'bg-gradient-to-r from-disha-purple via-disha-purple-light to-[#F59E0B]'
          }`}
        />

        {/* Mobile drag pill */}
        <div className="flex shrink-0 justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1.5 w-12 rounded-full bg-slate-300 dark:bg-ink-600" />
        </div>

        {/* Header */}
        <div className="relative flex shrink-0 items-start gap-3 px-5 pt-4 sm:px-6">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border shadow-sm ${
              isUrgent
                ? 'border-rose-500/25 bg-rose-500/10'
                : isHigh
                  ? 'border-amber-500/30 bg-amber-500/10'
                  : 'border-disha-purple/20 bg-gradient-to-br from-disha-purple/15 to-disha-purple-light/15 dark:border-disha-purple-light/25'
            }`}
          >
            {renderIcon()}
          </div>
          <div className="min-w-0 flex-1 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-disha-purple/20 bg-disha-purple/10 px-2 py-0.5 text-xs font-semibold text-disha-purple dark:border-disha-purple-light/25 dark:bg-disha-purple/25 dark:text-disha-purple-light">
                <BadgeCheck className="h-3 w-3" />
                Disha Admin
              </span>
              {priorityPill && (
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${
                    isUrgent
                      ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      : 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {priorityPill}
                </span>
              )}
            </div>
            {relativeTime && (
              <div className="mt-1.5 flex items-center gap-1 text-xs font-medium text-[var(--disha-text-muted)] dark:text-slate-500">
                <Clock3 className="h-3 w-3" />
                <span>{relativeTime}</span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss();
            }}
            aria-label="बंद करें"
            className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[var(--disha-text-muted)] transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-ink-700 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="relative overflow-y-auto px-5 pb-2 pt-3 sm:px-6">
          <h3
            id="direct-notif-title"
            className="text-question font-semibold leading-snug tracking-tight text-slate-900 dark:text-white"
          >
            {title}
          </h3>
          {message && (
            <p
              id="direct-notif-message"
              className="mt-2.5 whitespace-pre-wrap break-words rounded-2xl border border-[var(--disha-border-subtle)] bg-slate-50/90 p-4 text-sm font-medium leading-relaxed text-slate-700 dark:border-ink-600/80 dark:bg-ink-900/90 dark:text-slate-200"
            >
              {message}
            </p>
          )}
          {canNavigateDestination && destinationKey && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-disha-purple/10 px-2.5 py-1 text-xs font-semibold text-disha-purple dark:bg-disha-purple/20 dark:text-disha-purple-light">
              <ArrowRight className="h-3.5 w-3.5" />
              <span>{getNotificationDestinationLabel(destinationKey)}</span>
            </p>
          )}
        </div>

        {/* Footer actions */}
        <div className="relative shrink-0 px-5 pb-[calc(18px+env(safe-area-inset-bottom,0px))] pt-3 sm:px-6 sm:pb-6">
          <button
            ref={primaryButtonRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handlePrimary();
            }}
            className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-disha-purple to-disha-purple-deep text-base font-semibold text-white shadow-lg shadow-disha-purple/25 transition-ui hover:from-disha-purple-deep hover:to-[#4C28A6] active:scale-[0.98]"
          >
            {externalUrl ? (
              <ExternalLink className="h-4.5 w-4.5" />
            ) : canNavigateDestination ? (
              <ArrowRight className="h-4.5 w-4.5" />
            ) : (
              <CheckCheck className="h-5 w-5" />
            )}
            <span>{primaryLabel}</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss();
            }}
            className="mt-2 flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl text-sm font-bold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-ink-700 dark:hover:text-slate-200"
          >
            <Clock3 className="h-4 w-4" />
            <span>बाद में देखूँगा</span>
          </button>
          <p className="mt-1 text-center text-xs text-[var(--disha-text-muted)] dark:text-slate-500">
            कार्ड पर tap करने से यह Admin को पढ़ा हुआ दिखेगा
          </p>
        </div>
      </div>
    </div>
  );
};
