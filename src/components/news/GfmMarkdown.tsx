import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface GfmMarkdownProps {
  content: string;
  className?: string;
  onLinkClick?: (url: string) => void;
}

/**
 * Normalizes table syntax so that remark-gfm can parse both standard GFM tables
 * and tables without separator lines (Format A, B, C).
 */
export function normalizeGfmTables(markdown: string): string {
  if (!markdown || !markdown.includes("|")) return markdown;

  const lines = markdown.split("\n");
  const result: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Check if this line looks like a table row (has pipe and at least 2 non-empty cell segments)
    if (trimmed.includes("|")) {
      const segments = trimmed.split("|").map(s => s.trim()).filter(Boolean);
      if (segments.length >= 2) {
        // Collect consecutive table-like lines
        const tableLines: string[] = [line];
        let nextIdx = i + 1;
        while (nextIdx < lines.length && lines[nextIdx].trim().includes("|")) {
          const nextSegs = lines[nextIdx].trim().split("|").map(s => s.trim()).filter(Boolean);
          if (nextSegs.length >= 2 || /^[:|\-\s]+$/.test(lines[nextIdx].trim())) {
            tableLines.push(lines[nextIdx]);
            nextIdx++;
          } else {
            break;
          }
        }

        // If we found at least 2 table lines
        if (tableLines.length >= 2) {
          const secondLine = tableLines[1].trim();
          const hasSeparator = /^[:|\-\s]+$/.test(secondLine) && secondLine.includes("-");

          // Ensure proper formatting for remark-gfm
          if (!hasSeparator) {
            // Insert separator row after header line
            const colCount = segments.length;
            const separator = "|" + new Array(colCount).fill("---").join("|") + "|";
            result.push(tableLines[0]);
            result.push(separator);
            for (let k = 1; k < tableLines.length; k++) {
              result.push(tableLines[k]);
            }
          } else {
            for (const tl of tableLines) {
              result.push(tl);
            }
          }
          i = nextIdx;
          continue;
        }
      }
    }

    result.push(line);
    i++;
  }

  return result.join("\n");
}

/**
 * GfmMarkdown renders Markdown with GitHub Flavored Markdown (remark-gfm).
 * Specifically converts tables into responsive HTML <table> elements with
 * the required article-table-wrapper and responsive mobile styling.
 */
export const GfmMarkdown: React.FC<GfmMarkdownProps> = ({
  content,
  className = "",
  onLinkClick,
}) => {
  const normalized = normalizeGfmTables(content);

  return (
    <div className={`gfm-markdown-container ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: ({ children, ...props }) => (
            <div className="article-table-wrapper my-6 sm:my-8 overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 shadow-xs">
              <div className="overflow-x-auto w-full scrollbar-thin scrollbar-thumb-disha-purple-light/40 dark:scrollbar-thumb-ink-600">
                <table
                  className="w-full text-left text-xs sm:text-sm border-collapse min-w-[480px] tabular-nums"
                  {...props}
                >
                  {children}
                </table>
              </div>
              <div className="px-3.5 py-1.5 bg-[#F8FAFC] dark:bg-ink-900 border-t border-slate-200 dark:border-ink-600 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-disha-purple dark:text-disha-purple-light">Disha PYQ Exam Research Table</span>
                <span className="hidden sm:inline">Swipe horizontally on mobile ↔</span>
              </div>
            </div>
          ),
          thead: ({ children, ...props }) => (
            <thead
              className="bg-gradient-to-r from-disha-purple to-disha-purple-deep text-white border-b border-disha-purple-light/30"
              {...props}
            >
              {children}
            </thead>
          ),
          tbody: ({ children, ...props }) => (
            <tbody
              className="divide-y divide-slate-200/70 dark:divide-ink-600 font-hindi text-slate-900 dark:text-slate-50"
              {...props}
            >
              {children}
            </tbody>
          ),
          tr: ({ children, ...props }) => (
            <tr
              className="hover:bg-slate-100/70 dark:hover:bg-ink-700/70 even:bg-[#F8FAFC]/70 dark:even:bg-ink-700/35 transition-colors"
              {...props}
            >
              {children}
            </tr>
          ),
          th: ({ children, ...props }) => (
            <th
              scope="col"
              className="p-3.5 sm:p-4 font-black uppercase tracking-wider text-[11px] sm:text-xs text-white font-hindi"
              {...props}
            >
              {children}
            </th>
          ),
          td: ({ children, ...props }) => (
            <td
              className="p-3.5 sm:p-4 text-xs sm:text-sm leading-relaxed whitespace-normal break-words font-medium first:font-bold first:text-disha-purple dark:first:text-disha-purple-light font-hindi"
              {...props}
            >
              {children}
            </td>
          ),
          h1: ({ children, ...props }) => (
            <h2
              className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-50 font-hindi mt-8 mb-4 pb-2 border-b border-slate-200/80 dark:border-[#2C2252] flex items-center gap-2.5"
              {...props}
            >
              <span className="w-1.5 h-6 rounded-full bg-disha-purple dark:bg-disha-purple-light shrink-0" />
              <span>{children}</span>
            </h2>
          ),
          h2: ({ children, ...props }) => (
            <h2
              className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-50 font-hindi mt-8 mb-3.5 pb-2 border-b border-slate-200/80 dark:border-[#2C2252] flex items-center gap-2.5 scroll-mt-24"
              {...props}
            >
              <span className="w-1.5 h-5 rounded-full bg-disha-purple dark:bg-disha-purple-light shrink-0" />
              <span>{children}</span>
            </h2>
          ),
          h3: ({ children, ...props }) => (
            <h3
              className="text-base sm:text-lg font-extrabold text-slate-800 dark:text-slate-100 font-hindi mt-6 mb-2.5 scroll-mt-24"
              {...props}
            >
              {children}
            </h3>
          ),
          ul: ({ children, ...props }) => (
            <ul
              className="my-4 pl-6 space-y-2 list-disc marker:text-disha-purple dark:marker:text-disha-purple-light text-[16px] sm:text-[17px] leading-[1.8] text-slate-800 dark:text-slate-100/90 font-hindi"
              {...props}
            >
              {children}
            </ul>
          ),
          ol: ({ children, ...props }) => (
            <ol
              className="my-4 pl-6 space-y-2 list-decimal marker:font-bold marker:text-disha-purple dark:marker:text-disha-purple-light text-[16px] sm:text-[17px] leading-[1.8] text-slate-800 dark:text-slate-100/90 font-hindi"
              {...props}
            >
              {children}
            </ol>
          ),
          li: ({ children, ...props }) => (
            <li className="pl-1 leading-[1.8] break-words" {...props}>
              {children}
            </li>
          ),
          blockquote: ({ children, ...props }) => (
            <blockquote
              className="my-5 px-5 py-4 rounded-2xl bg-disha-purple/[0.06] dark:bg-disha-purple/15 border-l-4 border-disha-purple dark:border-disha-purple-light text-slate-800 dark:text-slate-100 font-hindi"
              {...props}
            >
              {children}
            </blockquote>
          ),
          hr: ({ ...props }) => (
            <hr className="my-7 border-slate-200/80 dark:border-[#2C2252]" {...props} />
          ),
          img: ({ src, alt, ...props }) => (
            <figure className="my-6">
              <img
                src={src}
                alt={alt || "DishaPYQ Exam Guide Illustration"}
                width={800}
                height={450}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full max-h-[420px] object-cover rounded-2xl border border-slate-200/80 dark:border-[#2C2252] shadow-xs"
                {...props}
              />
            </figure>
          ),
          code: ({ children, ...props }) => (
            <code
              className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light font-mono text-[13px] break-all"
              {...props}
            >
              {children}
            </code>
          ),
          p: ({ children, ...props }) => (
            <p
              className="text-[16.5px] sm:text-[17.5px] leading-[1.85] font-normal text-slate-800 dark:text-slate-100/90 font-hindi my-4 max-w-[740px] break-words"
              {...props}
            >
              {children}
            </p>
          ),
          a: ({ href, children, ...props }) => {
            const isInternal = href?.startsWith("/") || href?.includes(window.location.origin);
            const handleClick = (e: React.MouseEvent) => {
              if (isInternal && onLinkClick && href) {
                e.preventDefault();
                onLinkClick(href);
              }
            };

            return (
              <a
                href={href}
                onClick={handleClick}
                target={!isInternal ? "_blank" : "_self"}
                rel={!isInternal ? "noopener noreferrer" : undefined}
                className="text-disha-purple dark:text-disha-purple-light font-extrabold underline underline-offset-4 hover:text-disha-purple-deep dark:hover:text-disha-purple-deep transition-colors cursor-pointer"
                {...props}
              >
                {children}
              </a>
            );
          },
          strong: ({ children, ...props }) => (
            <strong className="font-extrabold text-slate-900 dark:text-slate-50" {...props}>
              {children}
            </strong>
          ),
          em: ({ children, ...props }) => (
            <em className="italic text-slate-900 dark:text-slate-50/90" {...props}>
              {children}
            </em>
          ),
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
};
