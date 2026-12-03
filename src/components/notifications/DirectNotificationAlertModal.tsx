import React from 'react';
import { CheckCheck, X, Sparkles, AlertCircle, Award, ExternalLink } from 'lucide-react';
import { AppNotification } from '../../types';
import { markDirectNotificationAsRead } from '../../utils/directNotificationService';
import { openExternalNotificationLink } from '../../utils/notificationsStorage';

interface DirectNotificationAlertModalProps {
  notification: AppNotification | null;
  onDismiss: () => void;
  onMarkAsRead: (id: string) => void;
}

export const DirectNotificationAlertModal: React.FC<DirectNotificationAlertModalProps> = ({
  notification,
  onDismiss,
  onMarkAsRead,
}) => {
  if (!notification) return null;

  const handleAcknowledge = async () => {
    onMarkAsRead(notification.id);
    await markDirectNotificationAsRead(notification.id);
    onDismiss();
  };

  const getIcon = () => {
    if (notification.category === 'exam' || (notification.priority as any) === 'urgent') {
      return <AlertCircle className="w-6 h-6 text-rose-500" />;
    }
    if (notification.priority === 'high') {
      return <Award className="w-6 h-6 text-amber-500" />;
    }
    return <Sparkles className="w-6 h-6 text-[#7045D8] dark:text-[#A78BFA]" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white dark:bg-[#1A1435] rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-[#31275E] space-y-4 animate-in zoom-in-95 duration-200 relative overflow-hidden">
        {/* Subtle decorative glow */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-[#7045D8]/10 rounded-full blur-2xl pointer-events-none" />

        {/* Top Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#7045D8]/10 dark:bg-[#7045D8]/20 flex items-center justify-center">
              {getIcon()}
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-[#7045D8] dark:text-[#A78BFA]">
                दिशा व्यवस्थापक संदेश • Disha Admin Notice
              </span>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                {notification.title || notification.hindiTitle || 'नई सूचना'}
              </h3>
            </div>
          </div>
          <button
            onClick={onDismiss}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Message Body */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#130E26] border border-slate-100 dark:border-[#2D2355] text-slate-800 dark:text-slate-200 text-sm leading-relaxed whitespace-pre-wrap font-medium">
          {notification.message || notification.hindiMessage}
        </div>

        {notification.actionType === 'open_link' && notification.actionData?.url && (
          <button
            type="button"
            onClick={async () => {
              await openExternalNotificationLink(notification.actionData?.url);
              await handleAcknowledge();
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.98] cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
            <span>लिंक खोलें (Open Link)</span>
          </button>
        )}

        {/* Action Buttons */}
        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onDismiss}
            className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            बाद में देखें (Dismiss)
          </button>
          <button
            type="button"
            onClick={handleAcknowledge}
            className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#7045D8] to-[#9065F5] hover:from-[#5B32BF] hover:to-[#7E52E8] text-white text-xs font-black shadow-lg shadow-[#7045D8]/25 flex items-center justify-center gap-1.5 transition-all active:scale-98"
          >
            <CheckCheck className="w-4 h-4" />
            <span>स्वीकार करें (Acknowledge)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
