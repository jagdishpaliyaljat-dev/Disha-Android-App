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
      className="fixed inset-x-0 bottom-0 z-50 w-full md:hidden pointer-events-none px-3"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 10px)" }}
    >
      <div className="relative mx-auto w-full max-w-md pointer-events-auto flex items-center justify-around gap-1 px-1.5 h-[62px] rounded-[28px] bg-white dark:bg-ink-900 border border-slate-200/90 dark:border-ink-600/80 shadow-[0_8px_30px_-6px_rgba(76,29,149,0.22),0_2px_8px_-2px_rgba(15,11,31,0.10)] dark:shadow-[0_10px_34px_-6px_rgba(0,0,0,0.65),0_0_0_1px_rgba(180,151,255,0.12)]">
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
                className="flex-1 min-w-0 h-full flex flex-col items-center justify-end pb-1.5 gap-0.5 px-0.5 select-none cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <span
                  className={`-mt-7 flex items-center justify-center w-[54px] h-[54px] rounded-full text-white ring-4 ring-disha-bg-light dark:ring-disha-bg-dark transition-ui duration-200 ${
                    isDishaAIOpen
                      ? "scale-105 bg-gradient-to-tr from-disha-purple via-disha-indigo to-disha-purple-light shadow-[0_10px_26px_-4px_rgba(109,40,217,0.72)]"
                      : "bg-gradient-to-tr from-disha-purple-deep via-disha-purple to-disha-indigo shadow-[0_8px_22px_-4px_rgba(109,40,217,0.58)] hover:brightness-105"
                  }`}
                >
                  <DishaAIIcon size={25} />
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
          const Icon = item.icon;
          return (
            <motion.button
              key={item.id}
              type="button"
              data-testid={`nav-tab-${item.id}`}
              onClick={() => handleTabClick(item.id)}
              aria-current={isActive ? "page" : undefined}
              aria-label={item.label}
              whileTap={{ scale: 0.92 }}
              transition={{ type: "spring", stiffness: 520, damping: 28 }}
              className="flex-1 min-w-0 h-full flex flex-col items-center justify-center gap-1 px-0.5 select-none cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <span
                className={`flex items-center justify-center transition-ui duration-200 ${
                  isActive
                    ? "text-disha-purple dark:text-disha-purple-light -translate-y-[1px]"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Icon className={isActive ? "w-[23px] h-[23px]" : "w-[22px] h-[22px]"} strokeWidth={isActive ? 2.4 : 1.8} />
              </span>
              <span
                className={`text-[12.5px] leading-tight tracking-[0.01em] transition-colors duration-200 truncate w-full text-center ${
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
