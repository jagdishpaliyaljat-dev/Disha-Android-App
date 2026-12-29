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

  const activeTabIndex = items.findIndex((item) => item.kind === "tab" && item.id === activeTab);

  return (
    <nav
      id="bottom-navigation-bar"
      aria-label="Primary Navigation"
      className="fixed inset-x-0 bottom-0 z-50 w-full bg-white dark:bg-ink-900 border-t border-[var(--disha-border-subtle)] dark:border-ink-600 shadow-[0_-2px_12px_-6px_rgba(15,11,31,0.10)]"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="relative mx-auto w-full max-w-lg md:max-w-xl lg:max-w-2xl flex items-center justify-around px-1.5 sm:px-4 h-[68px]">
        {activeTabIndex >= 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1.5 sm:inset-x-4 top-[9px] flex items-center"
          >
            <div
              data-testid="bottom-nav-sliding-pill"
              className="flex items-center justify-center transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              style={{
                width: `${100 / items.length}%`,
                transform: `translate3d(${activeTabIndex * 100}%, 0, 0)`,
              }}
            >
              <span className="block w-14 h-8 rounded-full bg-disha-purple/12 dark:bg-disha-purple-light/20" />
            </div>
          </div>
        )}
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
                  className={`-mt-6 flex items-center justify-center w-[48px] h-[48px] rounded-2xl ring-4 ring-white dark:ring-ink-900 transition-ui duration-200 shadow-card ${
                    isDishaAIOpen
                      ? "scale-105 bg-disha-purple-deep"
                      : "bg-disha-purple hover:bg-disha-purple-deep"
                  }`}
                >
                  <DishaAIIcon size={34} />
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
                <AppIcon
                  name={item.iconName}
                  size={24}
                  className={`relative z-10 transition-[opacity,transform,filter] duration-200 ease-out ${
                    isActive
                      ? "opacity-100 scale-105 saturate-100 drop-shadow-xs"
                      : "opacity-75 scale-100 saturate-75"
                  }`}
                />
              </span>
              <span
                className={`text-xs leading-tight tracking-[0.01em] transition-colors duration-200 truncate w-full text-center ${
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
