import React, { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { springs } from "../../lib/motion-tokens";

export interface SectionBarItem {
  id: string;
  numbering: string;
  text: string;
  level: number;
}

interface ArticleSectionBarProps {
  items: SectionBarItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
}

/**
 * Slim mobile sticky horizontal section-jump pill bar (News Articles only).
 * Automatically scrolls the active section pill into view and highlights it
 * with a GPU-only spring layoutId indicator.
 */
export const ArticleSectionBar: React.FC<ArticleSectionBarProps> = ({
  items,
  activeId,
  onSelect,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const topLevel = items.filter((it) => it.level === 2);
  const pills = topLevel.length >= 2 ? topLevel : items.slice(0, 10);

  useEffect(() => {
    if (!activeId || !scrollRef.current) return;
    const btn = scrollRef.current.querySelector<HTMLButtonElement>(
      `[data-section-pill="${CSS.escape ? CSS.escape(activeId) : activeId}"]`
    );
    if (btn) {
      btn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [activeId]);

  if (pills.length < 2) return null;

  return (
    <nav
      aria-label="Jump to article section"
      className="lg:hidden sticky top-[55px] z-30 bg-white/95 dark:bg-ink-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-ink-600"
    >
      <div
        ref={scrollRef}
        className="flex items-center gap-1.5 overflow-x-auto px-3 py-1.5 no-scrollbar"
      >
        {pills.map((item) => {
          const isActive = activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-section-pill={item.id}
              onClick={() => onSelect(item.id)}
              className={`relative min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                isActive
                  ? "text-white"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-700"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="article-section-pill-active"
                  transition={springs.snappy}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-disha-purple -z-0"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <span className="tabular-nums opacity-80">{item.numbering}</span>
                <span className="max-w-[150px] truncate font-hindi">{item.text}</span>
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
