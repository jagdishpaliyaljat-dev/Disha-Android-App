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
      className="fixed inset-x-0 z-50 mx-auto w-full max-w-[430px] px-4 md:hidden"
      style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 10px)" }}
    >
      <div className="relative">
        {/* soft premium glow under the bar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-2 -bottom-2 top-4 rounded-[32px] bg-gradient-to-r from-[#7045D8]/25 via-[#A78BFA]/15 to-[#7045D8]/25 blur-2xl"
        />

        <div className="relative w-full flex items-end justify-around gap-1 px-1.5 pt-2 pb-1.5 min-h-[72px] rounded-[28px] bg-white/88 dark:bg-[#17122C]/92 backdrop-blur-2xl border border-white/80 dark:border-white/10 shadow-[0_18px_50px_rgba(15,10,35,0.18),0_6px_18px_rgba(112,69,216,0.18)] ring-1 ring-black/[0.04] dark:ring-white/[0.06] transition-colors overflow-visible">
          {/* top highlight for glassy premium feel */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent dark:via-[#A78BFA]/50"
          />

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
                  transition={{ type: "spring", stiffness: 500, damping: 30 }}
                  className="flex-1 min-w-0 min-h-[60px] flex flex-col items-center justify-end pb-0.5 px-0.5 overflow-visible select-none cursor-pointer relative group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
                >
                  <div className="relative -mt-7 mb-1">
                    <span
                      aria-hidden="true"
                      className={`absolute inset-0 rounded-[20px] bg-gradient-to-br from-[#8B5CF6] to-[#5B32BF] blur-md transition-opacity duration-300 ${
                        isDishaAIOpen ? "opacity-70" : "opacity-40 group-hover:opacity-60"
                      }`}
                    />
                    <motion.div
                      animate={{ scale: isDishaAIOpen ? 1.04 : 1, y: isDishaAIOpen ? -2 : 0 }}
                      transition={{ type: "spring", stiffness: 420, damping: 24 }}
                      className={`relative w-[52px] h-[52px] rounded-[20px] bg-gradient-to-br from-[#7C4DFF] via-[#7045D8] to-[#5B32BF] text-white flex items-center justify-center border border-white/35 shadow-[0_10px_24px_rgba(112,69,216,0.45),inset_0_1px_0_rgba(255,255,255,0.45)] transition-all duration-200 ${
                        isDishaAIOpen ? "ring-2 ring-[#C4B5FD] ring-offset-2 ring-offset-white dark:ring-offset-[#17122C]" : ""
                      }`}
                    >
                      <DishaAIIcon size={22} glow />
                    </motion.div>
                  </div>
                  <span
                    className={`text-[10px] sm:text-[11px] tracking-tight leading-tight truncate w-full text-center transition-colors duration-200 ${
                      isDishaAIOpen
                        ? "text-[#5B32BF] dark:text-[#C4B5FD] font-extrabold"
                        : "text-[#7045D8] dark:text-[#A78BFA] font-bold"
                    }`}
                  >
                    {item.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`mt-1 h-1 rounded-full bg-[#7045D8] transition-all duration-300 ${
                      isDishaAIOpen ? "w-4 opacity-100" : "w-0 opacity-0"
                    }`}
                  />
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
                transition={{ type: "spring", stiffness: 500, damping: 30 }}
                className="flex-1 min-w-0 min-h-[60px] flex flex-col items-center justify-end pb-0.5 px-0.5 overflow-visible select-none cursor-pointer relative group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
              >
                <div className="relative flex items-center justify-center w-12 h-10 mb-1">
                  {isActive && (
                    <motion.span
                      layoutId="bottom-nav-active-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
                      className="absolute inset-0 rounded-2xl bg-gradient-to-b from-[#7C4DFF] to-[#5B32BF] shadow-[0_8px_18px_rgba(112,69,216,0.38),inset_0_1px_0_rgba(255,255,255,0.35)]"
                    />
                  )}
                  <motion.span
                    animate={{ y: isActive ? -1 : 0, scale: isActive ? 1.04 : 1 }}
                    transition={{ type: "spring", stiffness: 450, damping: 24 }}
                    className={`relative z-10 flex items-center justify-center transition-colors duration-200 ${
                      isActive
                        ? "text-white"
                        : "text-slate-500 dark:text-slate-400 group-hover:text-[#7045D8] dark:group-hover:text-[#C4B5FD]"
                    }`}
                  >
                    <Icon
                      className="w-[22px] h-[22px]"
                      strokeWidth={isActive ? 2.2 : 1.8}
                    />
                  </motion.span>
                  {item.hasLiveIndicator && !isActive && (
                    <span className="absolute top-1 right-1.5 z-10 flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/70" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#17122C]" />
                    </span>
                  )}
                </div>
                <span
                  className={`text-[10px] sm:text-[11px] tracking-tight transition-all duration-200 truncate w-full text-center leading-tight ${
                    isActive
                      ? "text-[#5B32BF] dark:text-[#C4B5FD] font-extrabold"
                      : "text-slate-500 dark:text-slate-400 font-semibold group-hover:text-slate-700 dark:group-hover:text-slate-200"
                  }`}
                >
                  {item.label}
                </span>
                <span
                  aria-hidden="true"
                  className={`mt-1 h-1 rounded-full bg-[#7045D8] transition-all duration-300 ${
                    isActive ? "w-4 opacity-100" : "w-0 opacity-0"
                  }`}
                />
              </motion.button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
