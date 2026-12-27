import * as React from "react";
import { Sun } from "lucide-react";

export type AdminThemeMode = "light" | "dark" | "amoled";

interface AdminThemeToggleProps {
  mode: AdminThemeMode;
  onCycle: () => void;
  onSelect?: (mode: AdminThemeMode) => void;
  variant?: "segmented" | "icon";
  className?: string;
}

/**
 * Alabaster Studio enforces pure Light Mode across the Admin Panel.
 * Existing props are preserved so callers remain API-compatible.
 */
export const AdminThemeToggle: React.FC<AdminThemeToggleProps> = ({
  variant = "segmented",
  className = "",
}) => {

  if (variant === "icon") {
    return (
      <div
        title="Alabaster Studio — Light Mode locked"
        aria-label="Alabaster Studio Light Mode"
        className={`relative h-9 px-2.5 rounded-full border-[0.75px] border-[#E8E5DF] bg-[#FFFFFF] flex items-center gap-1.5 text-[#4A4A46] select-none ${className}`}
      >
        <Sun className="w-3.5 h-3.5 text-[#0E5A46]" strokeWidth={1.9} aria-hidden="true" />
        <span className="hidden md:inline as-label-md text-[#4A4A46]">Studio</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-label="Alabaster Studio Light Mode"
      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-[16px] bg-[#F1EFEA] border-[0.75px] border-[#E8E5DF] ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Sun className="w-4 h-4 text-[#0E5A46] shrink-0" strokeWidth={1.9} aria-hidden="true" />
        <span className="as-label-md text-[#111110] truncate">Alabaster Light</span>
      </div>
      <span className="w-1.5 h-1.5 rounded-full bg-[#1F8A68] shrink-0" aria-hidden="true" />
    </div>
  );
};

export default AdminThemeToggle;
