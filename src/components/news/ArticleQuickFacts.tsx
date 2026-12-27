import React from "react";
import { motion } from "motion/react";
import { Info } from "lucide-react";
import { ArticleBlock } from "../../types";
import { motionGate } from "../../lib/motion-tokens";

export interface QuickFactItem {
  label: string;
  value: string;
}

const stripTags = (raw: string): string =>
  raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();

const truncateValue = (val: string, maxLen = 78): string => {
  if (val.length <= maxLen) return val;
  const cut = val.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLen * 0.5 ? cut.slice(0, lastSpace) : cut).trim()}…`;
};

/**
 * Automatically builds an "Exam at a Glance" quick-facts grid from the
 * article's first 2-column overview table (HTML or structured block).
 * Zero DB schema changes required; safely returns [] for non-exam articles.
 */
export function extractQuickFacts(
  htmlContent?: string | null,
  blocks?: ArticleBlock[] | null,
  maxItems = 6
): QuickFactItem[] {
  const items: QuickFactItem[] = [];

  // 1. Try block-based overview table first.
  if (Array.isArray(blocks) && blocks.length > 0) {
    const firstTable = blocks.find(
      (b) =>
        b.type === "table" &&
        Array.isArray(b.tableRows) &&
        b.tableRows.length >= 3 &&
        (b.tableHeaders?.length || 0) === 2
    );
    if (firstTable?.tableRows) {
      for (const row of firstTable.tableRows) {
        if (items.length >= maxItems) break;
        const label = stripTags(row.cells?.[0] || "");
        const value = stripTags(row.cells?.[1] || "");
        if (label && value && label.length <= 42) {
          items.push({ label, value: truncateValue(value) });
        }
      }
      if (items.length >= 3) return items;
      items.length = 0;
    }
  }

  // 2. Fall back to the first 2-column table inside raw HTML content.
  if (htmlContent && /<table\b/i.test(htmlContent)) {
    const tableMatch = htmlContent.match(/<table\b[\s\S]*?<\/table>/i);
    if (tableMatch) {
      const rowMatches = Array.from(
        tableMatch[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)
      );
      for (const r of rowMatches) {
        if (items.length >= maxItems) break;
        const cellMatches = Array.from(
          r[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)
        );
        if (cellMatches.length !== 2) continue;
        const label = stripTags(cellMatches[0][1]);
        const value = stripTags(cellMatches[1][1]);
        if (label && value && label.length <= 42) {
          items.push({ label, value: truncateValue(value) });
        }
      }
    }
  }

  return items.length >= 3 ? items : [];
}

interface ArticleQuickFactsProps {
  facts: QuickFactItem[];
  examShort?: string;
}

export const ArticleQuickFacts: React.FC<ArticleQuickFactsProps> = ({
  facts,
  examShort,
}) => {
  if (!facts || facts.length < 3) return null;
  const rich = motionGate.shouldAnimateRich();

  return (
    <motion.section
      aria-label="Exam quick overview"
      initial={{ opacity: 0, y: rich ? 10 : 0 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto w-full max-w-[720px] lg:mx-0 rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
            <Info className="w-4 h-4" />
          </div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 truncate font-hindi">
            {examShort ? `${examShort} Exam Snapshot (एक नज़र में)` : "Quick Overview (एक नज़र में)"}
          </h2>
        </div>
        <span className="text-[12px] font-semibold text-disha-purple-deep dark:text-disha-purple-light shrink-0 tabular-nums">
          {facts.length} Key Facts
        </span>
      </div>

      {/* Borderless tonal inset tiles (Flat Inset Rule from DESIGN.md) */}
      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {facts.map((fact) => (
          <div
            key={fact.label}
            className="rounded-xl bg-[#f4f2fa] dark:bg-[#130e26]/80 px-3 py-2.5 min-w-0"
          >
            <dt className="text-[12px] font-semibold text-slate-500 dark:text-slate-400 leading-snug truncate font-hindi">
              {fact.label}
            </dt>
            <dd className="mt-0.5 text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-snug break-words font-hindi tabular-nums">
              {fact.value}
            </dd>
          </div>
        ))}
      </dl>
    </motion.section>
  );
};
