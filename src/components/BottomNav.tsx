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
      className="fixed inset-x-0 bottom-0 z-50 w-full md:hidden bg-white dark:bg-ink-900 border-t border-slate-200/80 dark:border-ink-600/80"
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
                className="flex-1 min-w-0 min-h-[54px] flex flex-col items-center justify-center gap-1 px-0.5 select-none cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <span
                  className={`relative flex items-center justify-center w-14 h-8 rounded-full transition-colors duration-200 ${
                    isDishaAIOpen
                      ? "bg-disha-purple text-white"
                      : "text-slate-500 dark:text-slate-400 hover:bg-disha-purple/8 dark:hover:bg-disha-purple-light/12 hover:text-disha-purple dark:hover:text-disha-purple-light"
                  }`}
                >
                  <DishaAIIcon size={20} />
                </span>
                <span
                  className={`text-[11px] leading-tight tracking-[0.01em] truncate w-full text-center transition-colors duration-200 ${
                    isDishaAIOpen
                      ? "text-disha-purple-deep dark:text-disha-purple-light font-semibold"
                      : "text-slate-500 dark:text-slate-400 font-medium"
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
              className="flex-1 min-w-0 min-h-[54px] flex flex-col items-center justify-center gap-1 px-0.5 select-none cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <span className="relative flex items-center justify-center w-14 h-8 rounded-full">
                {isActive && (
                  <motion.span
                    layoutId="bottom-nav-active-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-disha-purple/12 dark:bg-disha-purple-light/20"
                  />
                )}
                <span
                  className={`relative z-10 flex items-center justify-center transition-colors duration-200 ${
                    isActive
                      ? "text-disha-purple dark:text-disha-purple-light"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  <Icon className="w-[20px] h-[20px]" strokeWidth={isActive ? 2.2 : 1.75} />
                </span>
              </span>
              <span
                className={`text-[11px] leading-tight tracking-[0.01em] transition-colors duration-200 truncate w-full text-center ${
                  isActive
                    ? "text-disha-purple-deep dark:text-disha-purple-light font-semibold"
                    : "text-slate-500 dark:text-slate-400 font-medium"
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
