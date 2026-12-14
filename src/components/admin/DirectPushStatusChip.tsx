import * as React from "react";

/**
 * Delivery-receipt chip for a direct notification row.
 * Status ladder shown in Admin: Sent (DB row) -> Push (this chip, written by
 * the send-fcm-push edge function) -> Seen (is_read, student tapped the card).
 */
export function pushStatusMeta(status?: string | null): { label: string; className: string } {
  switch (status) {
    case "sent":
      return {
        label: "Push ✓ device पर पहुँचा",
        className:
          "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20",
      };
    case "failed":
      return {
        label: "Push ✗ fail हुआ",
        className:
          "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20",
      };
    case "not_configured":
      return {
        label: "Push ⚠ server configured नहीं",
        className:
          "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20",
      };
    case "no_token":
      return {
        label: "Push — device token नहीं",
        className:
          "bg-slate-500/10 text-slate-500 dark:text-slate-400 border border-slate-500/20",
      };
    default:
      return {
        label: "Push —",
        className:
          "bg-slate-500/10 text-slate-400 dark:text-slate-500 border border-slate-500/20",
      };
  }
}

export const DirectPushStatusChip: React.FC<{ status?: string | null }> = ({ status }) => {
  const meta = pushStatusMeta(status);
  return (
    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.className}`}>
      {meta.label}
    </span>
  );
};
