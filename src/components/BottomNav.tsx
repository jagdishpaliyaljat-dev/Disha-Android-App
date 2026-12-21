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
    | { kind: "tab"; id: ActiveTab; label: string; icon: any }
    | { kind: "ai"; id: "disha_ai"; label: string };

  const items: NavItem[] = [
    { kind: "tab", id: "home", label: "Home", icon: Home },
    { kind: "tab", id: "topics", label: "Subjects", icon: BookOpen },
  ];

  if (showDishaAI) {
    items.push({ kind: "ai", id: "disha_ai", label: "Disha AI" });
  }

  if (isEnabled("live_tests")) {
    items.push({ kind: "tab", id: "live_tests", label: "Tests", icon: Trophy });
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
      className="fixed inset-x-0 bottom-0 z-50 w-full md:hidden bg-white dark:bg-ink-900 border-t border-slate-200 dark:border-ink-600"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px))" }}
    >
      <div className="relative w-full flex items-stretch justify-around gap-1 px-1.5 pt-1.5 pb-1.5">
        {items.map((item) => {
          if (item.kind === "ai") {
            return (
              <motion.button
                key={item.id}
                type="button"
                data-testid="nav-tab-disha_ai"
                onClick={handleAIClick}
                aria-label="Open Disha AI Tutor"
                aria-pressed={isDishaAIOpen}
                whileTap={{ scale: 0.94 }}
                transition={{ type: "spring", stiffness: 500, damping: 30 }}
                className="flex-1 min-w-0 min-h-[60px] flex flex-col items-center justify-center gap-1 px-0.5 select-none cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <span
                  className={`relative flex items-center justify-center w-[62px] h-[35px] rounded-full transition-colors duration-200 ${
                    isDishaAIOpen
                      ? "bg-disha-purple text-white shadow-xs"
                      : "bg-disha-purple/14 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light hover:bg-disha-purple/22 dark:hover:bg-disha-purple/35"
                  }`}
                >
                  <DishaAIIcon size={22} />
                </span>
                <span
                  className={`text-[13px] leading-tight tracking-[0.01em] truncate w-full text-center transition-colors duration-200 ${
                    isDishaAIOpen
                      ? "text-disha-purple-deep dark:text-disha-purple-light font-bold"
                      : "text-slate-700 dark:text-slate-200 font-semibold"
                  }`}
                >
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
              aria-label={item.label}
              whileTap={{ scale: 0.94 }}
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
              className="flex-1 min-w-0 min-h-[60px] flex flex-col items-center justify-center gap-1 px-0.5 select-none cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <span className="relative flex items-center justify-center w-[62px] h-[35px] rounded-full">
                {isActive && (
                  <motion.span
                    layoutId="bottom-nav-active-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-disha-purple shadow-xs"
                  />
                )}
                <span
                  className={`relative z-10 flex items-center justify-center transition-colors duration-200 ${
                    isActive
                      ? "text-white"
                      : "text-slate-700 dark:text-slate-200"
                  }`}
                >
                  <Icon className="w-[22px] h-[22px]" strokeWidth={isActive ? 2.2 : 1.9} />
                </span>
              </span>
              <span
                className={`text-[13px] leading-tight tracking-[0.01em] transition-colors duration-200 truncate w-full text-center ${
                  isActive
                    ? "text-disha-purple-deep dark:text-disha-purple-light font-bold"
                    : "text-slate-700 dark:text-slate-200 font-semibold"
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
