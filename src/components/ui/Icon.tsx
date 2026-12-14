import React from "react";
import type { LucideIcon } from "lucide-react";

/**
 * Shared icon contract (UI plan 2026-12-13): one Lucide set, token sizes,
 * stroke 2 by default (2.5 only for tiny bold marks), colour inherited from
 * the text role unless a semantic tone is requested. New code should use
 * this wrapper instead of hand-spelling size=/w-[..px]/stroke-[..] per icon.
 */
export type IconSize = "xs" | "sm" | "md" | "lg" | "xl";
export type IconTone = "inherit" | "brand" | "success" | "warning" | "danger" | "muted";

export interface IconProps {
  icon: LucideIcon;
  size?: IconSize;
  tone?: IconTone;
  /** "bold" bumps tiny marks to stroke 2.5; a number sets strokeWidth directly. */
  stroke?: number | "bold";
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}

const SIZE_CLASSES: Record<IconSize, string> = {
  xs: "w-3.5 h-3.5", // 14px compact
  sm: "w-4 h-4", // 16px inline default
  md: "w-5 h-5", // 20px prominent / header actions
  lg: "w-6 h-6", // 24px display
  xl: "w-8 h-8", // 32px hero / empty states
};

const TONE_CLASSES: Record<IconTone, string> = {
  inherit: "",
  brand: "text-disha-purple dark:text-disha-purple-light",
  success: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-600 dark:text-amber-400",
  danger: "text-rose-600 dark:text-rose-400",
  muted: "text-slate-400 dark:text-slate-500",
};

export const Icon: React.FC<IconProps> = ({
  icon: LucideGlyph,
  size = "sm",
  tone = "inherit",
  stroke,
  className = "",
  ...props
}) => {
  const strokeWidth =
    stroke === "bold" ? 2.5 : typeof stroke === "number" ? stroke : 2;
  return (
    <LucideGlyph
      className={`${SIZE_CLASSES[size]} shrink-0 ${TONE_CLASSES[tone]} ${className}`}
      strokeWidth={strokeWidth}
      aria-hidden={props["aria-hidden"] ?? true}
      focusable={false}
    />
  );
};

export default Icon;
