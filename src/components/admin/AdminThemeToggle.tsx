import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Eclipse, Moon, Sun } from "lucide-react";
import { springs } from "../../lib/motion-tokens";

export type AdminThemeMode = "light" | "dark" | "amoled";

const MODE_META: Record<
  AdminThemeMode,
  { label: string; nextLabel: string; Icon: React.ElementType }
> = {
  light: { label: "Light Mode", nextLabel: "Switch to Dark Mode", Icon: Sun },
  dark: { label: "Charcoal Dark Mode", nextLabel: "Switch to AMOLED Black", Icon: Moon },
  amoled: { label: "AMOLED Black Mode", nextLabel: "Switch to Light Mode", Icon: Eclipse },
};

interface AdminThemeToggleProps {
  mode: AdminThemeMode;
  onCycle: () => void;
  onSelect?: (mode: AdminThemeMode) => void;
  variant?: "segmented" | "icon";
  className?: string;
}

/**
 * 3-state admin theme control — Light / Charcoal Dark / AMOLED Black.
 * App settings (darkMode + amoledBlack) are the single source of truth;
 * this component only renders state and forwards intent.
 * `segmented` = sidebar (direct select when onSelect given, else cycle).
 * `icon` = top header (single cycling button with animated icon swap).
 */
export const AdminThemeToggle: React.FC<AdminThemeToggleProps> = ({
  mode,
  onCycle,
  onSelect,
  variant = "segmented",
  className = "",
}) => {
  const meta = MODE_META[mode];
  const CurrentIcon = meta.Icon;

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={onCycle}
        title={`${meta.label} — ${meta.nextLabel}`}
        aria-label={meta.nextLabel}
        className={`relative w-10 h-10 rounded-xl flex items-center justify-center admin-text-2 hover:text-[var(--disha-text-primary)] hover:bg-disha-purple/10 dark:hover:bg-disha-purple-light/10 cursor-pointer admin-focus overflow-hidden ${className}`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={mode}
            initial={{ opacity: 0, y: 8, rotate: -30 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            exit={{ opacity: 0, y: -8, rotate: 30 }}
            transition={springs.snappy}
            className="flex items-center justify-center"
            aria-hidden="true"
          >
            <CurrentIcon className="w-[18px] h-[18px]" />
          </motion.span>
        </AnimatePresence>
      </button>
    );
  }

  const modes: AdminThemeMode[] = ["light", "dark", "amoled"];
  const pillId = React.useId().replace(/[^a-zA-Z0-9]/g, "");

  return (
    <div
      role="radiogroup"
      aria-label="Admin theme"
      className={`grid grid-cols-3 gap-1 p-1 rounded-2xl admin-surface ${className}`}
    >
      {modes.map((m) => {
        const Icon = MODE_META[m].Icon;
        const active = mode === m;
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={MODE_META[m].label}
            title={MODE_META[m].label}
            onClick={() => (onSelect ? onSelect(m) : onCycle())}
            className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] px-1 rounded-xl text-[10px] font-bold cursor-pointer admin-focus transition-colors duration-150 ${
              active
                ? "text-white"
                : "admin-text-2 hover:text-[var(--disha-text-primary)] hover:bg-disha-purple/10 dark:hover:bg-disha-purple-light/10"
            }`}
          >
            {active && (
              <motion.span
                layoutId={`admin-theme-${pillId}`}
                transition={springs.snappy}
                className="absolute inset-0 rounded-xl bg-disha-purple shadow-[0_2px_10px_-2px_rgba(112,69,216,0.55)]"
                aria-hidden="true"
              />
            )}
            <Icon className="w-4 h-4 relative z-10" aria-hidden="true" />
            <span className="relative z-10 leading-none">
              {m === "light" ? "Light" : m === "dark" ? "Dark" : "AMOLED"}
            </span>
          </button>
        );
      })}
    </div>
  );
};

export default AdminThemeToggle;
