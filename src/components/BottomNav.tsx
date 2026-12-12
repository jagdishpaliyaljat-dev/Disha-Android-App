import React from "react";
import { motion } from "motion/react";
import { ActiveTab } from "../types";
import { Home, BookOpen, User, Trophy } from "lucide-react";
import { triggerHaptic, playClickSound } from "../utils/audioFeedback";
import { useAppFeatures } from "../utils/featureControlService";
import { DishaAIIcon } from "./DishaAIIcon";

interface BottomNavProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  wrongCount?: number;
  dueCount?: number;
  isAdmin?: boolean;
  onOpenDishaAI?: () => void;
  isDishaAIOpen?: boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onChangeTab,
  onOpenDishaAI,
  isDishaAIOpen = false,
}) => {
  const { isEnabled } = useAppFeatures();
  const showDishaAI = isEnabled("disha_ai") && typeof onOpenDishaAI === "function";

  type NavItem =
    | { kind: "tab"; id: ActiveTab; label: string; icon: any; hasLiveIndicator?: boolean }
    | { kind: "ai"; id: "disha_ai"; label: string };

  const items: NavItem[] = [
    { kind: "tab", id: "home", label: "Home", icon: Home },
    { kind: "tab", id: "topics", label: "Subjects", icon: BookOpen },
  ];

  if (showDishaAI) {
    items.push({ kind: "ai", id: "disha_ai", label: "Disha AI" });
  }

  if (isEnabled("live_tests")) {
    items.push({ kind: "tab", id: "live_tests", label: "Tests", icon: Trophy, hasLiveIndicator: true });
  }

  items.push({ kind: "tab", id: "profile", label: "Profile", icon: User });

  const handleTabClick = (tabId: ActiveTab) => {
    triggerHaptic("light");
    playClickSound();
    React.startTransition(() => {
      onChangeTab(tabId);
    });
  };

  const handleAIClick = () => {
    triggerHaptic("medium");
    playClickSound();
    onOpenDishaAI?.();
  };

  return (
    <nav
      id="bottom-navigation-bar"
      aria-label="Primary Navigation"
      className="fixed inset-x-3 z-50 mx-auto w-full max-w-md md:hidden"
      style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}
    >
      <div className="w-full flex items-center justify-around gap-1 px-2 min-h-[62px] rounded-full bg-white/90 dark:bg-[#1B1536]/90 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-[0_16px_40px_rgba(112,69,216,0.22)] ring-1 ring-black/[0.03] dark:ring-white/[0.05] transition-colors">
        {items.map((item) => {
          if (item.kind === "ai") {
            return (
              <motion.button
                key={item.id}
                type="button"
                data-testid="nav-tab-disha_ai"
                onClick={handleAIClick}
                aria-label="Open Disha AI Tutor"
                whileTap={{ scale: 0.9 }}
                transition={{ type: "spring", stiffness: 500, damping: 30 }}
                className="flex-1 min-w-0 min-h-[54px] flex flex-col items-center justify-center py-1 px-0.5 overflow-hidden select-none cursor-pointer relative group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
              >
                <motion.div
                  animate={{ scale: isDishaAIOpen ? 1.08 : 1 }}
                  transition={{ type: "spring", stiffness: 450, damping: 24 }}
                  className={`w-10 h-10 -mt-2 rounded-2xl bg-gradient-to-br from-[#7045D8] to-[#5B32BF] text-white flex items-center justify-center shadow-md shadow-[#7045D8]/35 border border-[#A78BFA]/40 group-hover:scale-105 transition-shadow duration-200 ${
                    isDishaAIOpen ? "ring-2 ring-[#A78BFA] shadow-lg shadow-[#7045D8]/45" : ""
                  }`}
                >
                  <DishaAIIcon size={20} glow />
                </motion.div>
                <span className="text-[11px] sm:text-xs mt-1 tracking-tight leading-tight truncate w-full text-center text-[#7045D8] dark:text-[#A78BFA] font-extrabold">
                  {item.label}
                </span>
              </motion.button>
            );
          }

          const isActive = activeTab === item.id;
          const Icon = item.icon;
          return (
            <motion.button
              key={item.id}
              type="button"
              data-testid={`nav-tab-${item.id}`}
              onClick={() => handleTabClick(item.id)}
              aria-current={isActive ? "page" : undefined}
              whileTap={{ scale: 0.9 }}
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
              className="flex-1 min-w-0 min-h-[52px] flex flex-col items-center justify-center py-1 px-0.5 overflow-hidden select-none cursor-pointer relative group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
            >
              <div
                className={`relative flex items-center justify-center px-3.5 py-1.5 rounded-full transition-colors duration-200 ${
                  isActive
                    ? "text-white"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="bottom-nav-active-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
                    className="absolute inset-0 rounded-full bg-[#7045D8] shadow-md shadow-[#7045D8]/35"
                  />
                )}
                <motion.span
                  animate={{ scale: isActive ? 1.08 : 1 }}
                  transition={{ type: "spring", stiffness: 450, damping: 24 }}
                  className="relative z-10 flex items-center justify-center"
                >
                  <Icon
                    className="w-5 h-5"
                    strokeWidth={isActive ? 2.5 : 1.8}
                  />
                </motion.span>
                {item.hasLiveIndicator && !isActive && (
                  <span className="absolute top-1 right-2 z-10 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0F0A1E] animate-pulse" />
                )}
              </div>
              <span
                className={`text-[11px] sm:text-xs mt-1 tracking-tight transition-colors duration-200 truncate w-full text-center leading-tight ${
                  isActive
                    ? "text-[#7045D8] dark:text-[#A78BFA] font-extrabold"
                    : "text-slate-600 dark:text-slate-400 font-semibold"
                }`}
              >
                {item.label}
              </span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
};
