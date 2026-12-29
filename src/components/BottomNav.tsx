import React from "react";
import { motion } from "motion/react";
import { ActiveTab } from "../types";
import { triggerHaptic, playClickSound } from "../utils/audioFeedback";
import { useAppFeatures } from "../utils/featureControlService";
import { DishaAIIcon } from "./DishaAIIcon";
import { AppIcon, type AppIconName } from "./ui/AppIcon";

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
    | { kind: "tab"; id: ActiveTab; label: string; iconName: AppIconName }
    | { kind: "ai"; id: "disha_ai"; label: string };

  const items: NavItem[] = [
    { kind: "tab", id: "home", label: "Home", iconName: "home" },
    { kind: "tab", id: "topics", label: "Subjects", iconName: "subjects" },
  ];

  if (showDishaAI) {
    items.push({ kind: "ai", id: "disha_ai", label: "Disha AI" });
  }

  if (isEnabled("live_tests")) {
    items.push({ kind: "tab", id: "live_tests", label: "Tests", iconName: "tests" });
  }

  items.push({ kind: "tab", id: "profile", label: "Profile", iconName: "profile" });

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
      className="fixed inset-x-0 bottom-0 z-50 w-full bg-white dark:bg-ink-900 border-t border-slate-200/80 dark:border-ink-700/90 shadow-[0_-4px_20px_-8px_rgba(15,11,31,0.12)]"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="relative mx-auto w-full max-w-lg md:max-w-xl lg:max-w-2xl flex items-center justify-around gap-1 px-1.5 md:gap-3 lg:gap-4 sm:px-4 h-[68px]">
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
                whileTap={{ scale: 0.92 }}
                transition={{ type: "spring", stiffness: 520, damping: 28 }}
                className="flex-1 min-w-0 h-full flex flex-col items-center justify-end pb-1.5 gap-1 px-0.5 select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-xl"
              >
                <span
                  className={`-mt-6 flex items-center justify-center w-[48px] h-[48px] rounded-2xl text-white ring-4 ring-white dark:ring-ink-900 transition-ui duration-200 ${
                    isDishaAIOpen
                      ? "scale-105 bg-gradient-to-tr from-disha-purple via-disha-indigo to-disha-purple-light shadow-[0_8px_20px_-4px_rgba(109,40,217,0.68)]"
                      : "bg-gradient-to-tr from-disha-purple-deep via-disha-purple to-disha-indigo shadow-[0_6px_16px_-4px_rgba(109,40,217,0.48)]"
                  }`}
                >
                  <DishaAIIcon size={24} />
                </span>
                <span
                  className={`text-xs leading-tight tracking-[0.01em] truncate w-full text-center transition-colors duration-200 ${
                    isDishaAIOpen
                      ? "text-disha-purple-deep dark:text-disha-purple-light font-bold"
                      : "text-slate-600 dark:text-slate-300 font-semibold"
                  }`}
                >
                  {item.label}
                </span>
              </motion.button>
            );
          }

          const isActive = activeTab === item.id;
          return (
            <motion.button
              key={item.id}
              type="button"
              data-testid={`nav-tab-${item.id}`}
              onClick={() => handleTabClick(item.id)}
              aria-current={isActive ? "page" : undefined}
              aria-label={item.label}
              whileTap={{ scale: 0.94 }}
              transition={{ type: "spring", stiffness: 520, damping: 30 }}
              className="m3-press flex-1 min-w-0 h-full flex flex-col items-center justify-center gap-1 px-0.5 select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-xl"
            >
              <span className="relative flex items-center justify-center w-14 h-8">
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-full bg-disha-purple/12 dark:bg-disha-purple-light/20 transition-[opacity,transform] duration-200 ease-out ${
                    isActive ? "opacity-100 scale-100" : "opacity-0 scale-75"
                  }`}
                />
                <AppIcon
                  name={item.iconName}
                  size={22}
                  strokeWidth={isActive ? 2.3 : 1.9}
                  className={`relative z-10 transition-colors duration-200 ${
                    isActive
                      ? "text-disha-purple dark:text-disha-purple-light"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                />
              </span>
              <span
                className={`text-[12px] leading-tight tracking-[0.01em] transition-colors duration-200 truncate w-full text-center ${
                  isActive
                    ? "text-disha-purple-deep dark:text-disha-purple-light font-bold"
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
