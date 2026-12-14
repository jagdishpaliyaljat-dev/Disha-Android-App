import React, { useEffect } from 'react';
import { CheckCheck, X, Sparkles, AlertCircle, Award, ExternalLink } from 'lucide-react';
import { AppNotification, ActiveTab } from '../../types';
import { markDirectNotificationAsRead } from '../../utils/directNotificationService';
import { openExternalNotificationLink } from '../../utils/notificationsStorage';

interface DirectNotificationAlertModalProps {
  notification: AppNotification | null;
  onDismiss: () => void;
  onMarkAsRead: (id: string) => void;
  onNavigateTab?: (tab: ActiveTab) => void;
}

export const DirectNotificationAlertModal: React.FC<DirectNotificationAlertModalProps> = ({
  notification,
  onDismiss,
  onMarkAsRead,
  onNavigateTab,
}) => {
  useEffect(() => {
    if (!notification) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [notification, onDismiss]);

  if (!notification) return null;

  const isUrgent = notification.category === 'exam' || (notification.priority as any) === 'urgent';
  const isHigh = notification.priority === 'high';

  const handleAcknowledge = async () => {
    onMarkAsRead(notification.id);
    await markDirectNotificationAsRead(notification.id);
    onDismiss();
  };

  const renderIcon = () => {
    if (isUrgent) {
      return <AlertCircle className="w-[18px] h-[18px] text-rose-500 dark:text-rose-400" />;
    }
    if (isHigh) {
      return <Award className="w-[18px] h-[18px] text-amber-500 dark:text-amber-400" />;
    }
    return <Sparkles className="w-[18px] h-[18px] text-disha-purple dark:text-disha-purple-light" />;
  };

  const badgeLabel = isUrgent
    ? 'Disha Admin • Urgent'
    : isHigh
      ? 'Disha Admin • Priority'
      : 'Disha Admin';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onDismiss}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="direct-notif-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[376px] bg-white/95 dark:bg-ink-800/95 backdrop-blur-xl rounded-[20px] shadow-[0_20px_50px_-12px_rgba(112,69,216,0.3)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.7)] border border-disha-purple/20 dark:border-ink-600 animate-in zoom-in-95 duration-200 relative overflow-hidden"
      >
        {/* Top Brand Gradient Accent Bar */}
        <div
          className={`h-1 w-full ${
            isUrgent
              ? 'bg-gradient-to-r from-rose-500 via-disha-purple to-amber-500'
              : 'bg-gradient-to-r from-disha-purple via-disha-purple-light to-[#F59E0B]'
          }`}
        />

        {/* Subtle Brand Ambient Glow */}
        <div className="absolute -top-6 -right-6 w-24 h-24 bg-disha-purple/12 dark:bg-disha-purple/20 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-6 -left-6 w-20 h-20 bg-amber-400/10 rounded-full blur-2xl pointer-events-none" />

        <div className="p-4 sm:p-[18px] space-y-3 relative">
          {/* Header */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center border ${
                  isUrgent
                    ? 'bg-rose-500/10 border-rose-500/20'
                    : isHigh
                      ? 'bg-amber-500/10 border-amber-500/25'
                      : 'bg-gradient-to-br from-disha-purple/15 to-disha-purple-light/15 border-disha-purple/20 dark:border-disha-purple-light/25'
                }`}
              >
                {renderIcon()}
              </div>
              <div className="min-w-0">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light border border-disha-purple/15 dark:border-disha-purple-light/20">
                  {badgeLabel}
                </span>
                <h3
                  id="direct-notif-title"
                  className="text-[15px] font-extrabold text-slate-900 dark:text-white leading-snug tracking-tight mt-1"
                >
                  {notification.title || notification.hindiTitle || 'New Notice'}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close"
              className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-700 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Message Body */}
          <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-ink-900/90 border border-slate-200/70 dark:border-ink-600/80 text-slate-700 dark:text-slate-200 text-[13px] leading-relaxed whitespace-pre-wrap font-medium">
            {notification.message || notification.hindiMessage}
          </div>

          {/* Optional Action Link / Deep Link */}
          {notification.actionType === 'open_link' && notification.actionData?.url && (
            <button
              type="button"
              onClick={async () => {
                await openExternalNotificationLink(notification.actionData?.url);
                await handleAcknowledge();
              }}
              className="w-full py-2 px-3.5 rounded-xl bg-disha-purple-deep hover:bg-[#4C28A6] text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm transition-ui active:scale-[0.98] cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Link</span>
            </button>
          )}
          {notification.actionType === 'open_tab' && notification.actionData?.tab && onNavigateTab && (
            <button
              type="button"
              onClick={async () => {
                const targetTab = notification.actionData?.tab as ActiveTab;
                await handleAcknowledge();
                onNavigateTab(targetTab);
              }}
              className="w-full py-2 px-3.5 rounded-xl bg-disha-purple-deep hover:bg-[#4C28A6] text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm transition-ui active:scale-[0.98] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Open Section</span>
            </button>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onDismiss}
              className="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-ink-700 transition-colors cursor-pointer"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={handleAcknowledge}
              className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-disha-purple to-disha-purple-deep hover:from-disha-purple-deep hover:to-[#4C28A6] text-white text-xs font-black shadow-md shadow-disha-purple/25 flex items-center justify-center gap-1.5 transition-ui active:scale-[0.98] cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Acknowledge</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
