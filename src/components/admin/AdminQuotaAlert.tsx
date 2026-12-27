import * as React from "react";
import { 
  AlertTriangle, 
  Wifi, 
  WifiOff, 
  CheckCircle2,
  X
} from "lucide-react";
import { isSupabaseConfigured } from "../../lib/supabase";

export const AdminQuotaAlert: React.FC = () => {
  const [isDismissed, setIsDismissed] = React.useState(false);

  // In Supabase PostgreSQL, there are no artificial 50k read / 20k write daily circuit breakers.
  // We only alert if Supabase credentials are completely missing.
  if (isDismissed || isSupabaseConfigured()) {
    return null;
  }

  return (
    <div className="mx-[22px] sm:mx-6 mt-4 p-4 rounded-[20px] bg-[#FBF2E1] border-[0.75px] border-[#E8D5B0] flex items-center justify-between gap-3 text-[#9E6312]">
      <div className="flex items-center gap-2.5 as-body-sm">
        <WifiOff className="w-4 h-4 shrink-0 text-[#9E6312]" strokeWidth={1.75} />
        <span>
          Supabase environment variables (VITE_SUPABASE_URL) not detected. Operating in Local IndexedDB mode.
        </span>
      </div>
      <button
        onClick={() => setIsDismissed(true)}
        className="w-7 h-7 rounded-full flex items-center justify-center text-[#9E6312] hover:bg-[#FFFFFF]/70 transition-colors cursor-pointer"
        aria-label="Dismiss alert"
      >
        <X className="w-4 h-4" strokeWidth={1.75} />
      </button>
    </div>
  );
};

export default AdminQuotaAlert;
