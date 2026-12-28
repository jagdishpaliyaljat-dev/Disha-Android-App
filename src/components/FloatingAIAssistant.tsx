import React from "react";
import { motion } from "motion/react";
import { DishaAIIcon } from "./DishaAIIcon";
import { triggerHaptic } from "../utils/audioFeedback";
import { pressSpring } from "../utils/motionPresets";

export interface FloatingAIAssistantProps {
  onOpen: () => void;
  isHidden?: boolean;
}

export const FloatingAIAssistant: React.FC<FloatingAIAssistantProps> = ({ onOpen, isHidden }) => {
  if (isHidden) return null;

  return (
    <aside
      aria-label="Disha AI Companion Trigger"
      className="floating-ai-assistant fixed bottom-24 md:bottom-8 right-3.5 sm:right-6 z-40 group pointer-events-auto select-none"
    >
      <motion.button
        type="button"
        initial={{ opacity: 0, scale: 0.88, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        whileTap={{ scale: 0.94 }}
        transition={pressSpring}
        onClick={() => {
          triggerHaptic("light");
          onOpen();
        }}
        aria-label="Open Disha AI Companion"
        title="Disha AI Companion — 24x7 Rajasthan Exam AI Mentor"
        className="relative min-h-[46px] flex items-center gap-2.5 pl-2 pr-4 py-1.5 disha-hero-gradient text-white font-semibold rounded-full shadow-pop transition-ui cursor-pointer border border-white/25 ring-2 ring-disha-purple/15 dark:ring-disha-purple-light/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple-light"
      >
        {/* Next-Gen Disha AI Emblem Container */}
        <div className="relative w-8 h-8 rounded-full bg-white/15 border border-white/30 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
          <DishaAIIcon size={20} glow />
        </div>

        {/* AI Brand Label & Live Status Indicator */}
        <div className="relative flex flex-col items-start leading-none gap-0.5">
          <div className="flex items-center gap-1.5">
            <span className="text-xs tracking-tight font-bold text-white whitespace-nowrap">
              Disha AI
            </span>
            <span
              className="w-1.5 h-1.5 rounded-full bg-emerald-300 shrink-0 ring-2 ring-emerald-400/35"
              title="AI Mentor Online"
              aria-hidden="true"
            />
          </div>
          <span className="text-xs text-white/80 font-medium whitespace-nowrap hidden sm:inline">
            Ask Mentor
          </span>
        </div>
      </motion.button>
    </aside>
  );
};
