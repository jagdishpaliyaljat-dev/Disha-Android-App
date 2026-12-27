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
        className: "bg-[#EAF2EF] text-[#093E30] border-[#C9DDD5]",
      };
    case "failed":
      return {
        label: "Push ✗ fail हुआ",
        className: "bg-[#FCEEEB] text-[#B8422B] border-[#EBC8C0]",
      };
    case "not_configured":
      return {
        label: "Push ⚠ server configured नहीं",
        className: "bg-[#FBF2E1] text-[#9E6312] border-[#E8D5B0]",
      };
    case "no_token":
      return {
        label: "Push — device token नहीं",
        className: "bg-[#F1EFEA] text-[#4A4A46] border-[#E8E5DF]",
      };
    default:
      return {
        label: "Push —",
        className: "bg-[#F1EFEA] text-[#7D7C76] border-[#E8E5DF]",
      };
  }
}

export const DirectPushStatusChip: React.FC<{ status?: string | null }> = ({ status }) => {
  const meta = pushStatusMeta(status);
  return (
    <span className={`shrink-0 rounded-full border-[0.75px] px-2.5 py-0.5 as-eyebrow ${meta.className}`}>
      {meta.label}
    </span>
  );
};
