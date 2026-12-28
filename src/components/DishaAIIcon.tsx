import React from "react";
import { AppIcon } from "./ui/AppIcon";

export interface DishaAIIconProps {
  size?: number | string;
  className?: string;
  glow?: boolean;
}

/**
 * DishaAIIcon - Real PNG emblem for Disha AI.
 * Keeps the existing API so BottomNav, FloatingAIAssistant, and
 * DishaAITutorModal all render the crisp transparent PNG icon.
 */
export const DishaAIIcon: React.FC<DishaAIIconProps> = ({
  size = 24,
  className = "",
  glow = false,
}) => {
  const numericSize =
    typeof size === "number"
      ? size
      : Number.parseInt(String(size), 10) || 24;

  return (
    <AppIcon
      name="disha-ai"
      size={numericSize}
      className={`rounded-full ${
        glow ? "drop-shadow-[0_0_6px_rgba(167,139,250,0.65)]" : ""
      } ${className}`}
    />
  );
};
