import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { RichText } from "./RichText";
import { normalizeGfmTables } from "./GfmMarkdown";

interface AIMessageRendererProps {
  content: string;
  className?: string;
}

/**
 * Checks if a string or child contains math expressions ($...$, $$...$$, \(...\), \[...\])
 * and renders them via RichText; otherwise returns original text.
 */
function renderContentWithMath(child: React.ReactNode): React.ReactNode {
  if (typeof child === "string") {
    if (
      child.includes("$") ||
      child.includes("\\[") ||
      child.includes("\\(") ||
      child.includes("\\begin{") ||
      /<(?:sup|sub)\b/i.test(child) ||
      child.includes("[image:") ||
      child.includes("[diagram:") ||
      child.includes("[\u091a\u093f\u0924\u094d\u0930:")
    ) {
      return <RichText content={child} inline enablePronunciation={false} />;
    }
    return child;
  }
  return child;
}

const AIMessageRendererInner: React.FC<AIMessageRendererProps> = ({
  content,
  className = "",
}) => {
  if (!content) return null;

  const normalized = normalizeGfmTables(content);

  return (
    <div
      className={`ai-message-markdown text-[14px] sm:text-[15px] leading-[1.65] text-[var(--disha-text-primary)] break-words ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ node, children, className: pClass, ...props }) => (
            <p className={`mb-2.5 last:mb-0 leading-[1.68] ${pClass || ""}`} {...props}>
              {React.Children.map(children, renderContentWithMath)}
            </p>
          ),
          strong: ({ node, children, ...props }) => (
            <strong
              className="font-semibold text-[var(--disha-text-primary)]"
              {...props}
            >
              {React.Children.map(children, renderContentWithMath)}
            </strong>
          ),
          em: ({ node, children, ...props }) => (
            <em
              className="italic text-[var(--disha-text-secondary)] font-medium"
              {...props}
            >
              {React.Children.map(children, renderContentWithMath)}
            </em>
          ),
          h1: ({ node, children, ...props }) => (
            <h1
              className="font-bold text-[16px] sm:text-[17.5px] leading-[1.38] tracking-tight text-[var(--disha-text-primary)] mt-3.5 first:mt-0 mb-2 pb-1.5 border-b border-[var(--disha-border-subtle)] flex items-center gap-2"
              {...props}
            >
              <span
                className="inline-block w-1 h-4 rounded-full bg-disha-purple dark:bg-disha-purple-light shrink-0"
                aria-hidden="true"
              />
              <span>{children}</span>
            </h1>
          ),
          h2: ({ node, children, ...props }) => (
            <h2
              className="font-bold text-[15px] sm:text-[16px] leading-[1.4] tracking-tight text-disha-purple-deep dark:text-disha-purple-light mt-3.5 first:mt-0 mb-1.5 pb-1 border-b border-[var(--disha-border-subtle)]/80"
              {...props}
            >
              {children}
            </h2>
          ),
          h3: ({ node, children, ...props }) => (
            <h3
              className="font-semibold text-[14px] sm:text-[15px] leading-[1.45] text-[var(--disha-text-primary)] mt-2.5 first:mt-0 mb-1"
              {...props}
            >
              {children}
            </h3>
          ),
          ul: ({ node, children, ...props }) => (
            <ul
              className="list-disc pl-5 space-y-1.5 my-2.5 text-[var(--disha-text-secondary)] marker:text-disha-purple dark:marker:text-disha-purple-light"
              {...props}
            >
              {children}
            </ul>
          ),
          ol: ({ node, children, ...props }) => (
            <ol
              className="list-decimal pl-5 space-y-1.5 my-2.5 text-[var(--disha-text-secondary)] marker:text-disha-purple dark:marker:text-disha-purple-light marker:font-semibold"
              {...props}
            >
              {children}
            </ol>
          ),
          li: ({ node, children, ...props }) => (
            <li className="leading-[1.65] pl-0.5" {...props}>
              {React.Children.map(children, renderContentWithMath)}
            </li>
          ),
          blockquote: ({ node, children, ...props }) => (
            <blockquote
              className="border-l-[3px] border-disha-purple dark:border-disha-purple-light pl-3.5 pr-3 py-2.5 my-3 bg-[var(--disha-bg-subtle)] rounded-r-xl text-[var(--disha-text-secondary)] text-[13.5px] sm:text-[14.5px] leading-[1.65]"
              {...props}
            >
              {children}
            </blockquote>
          ),
          code: ({ node, className: codeClass, children, ...props }: any) => {
            const isBlock = codeClass || (typeof children === "string" && children.includes("\n"));
            if (!isBlock) {
              return (
                <code
                  className="px-1.5 py-0.5 rounded-md bg-[var(--disha-bg-subtle)] text-disha-purple-deep dark:text-disha-purple-light tabular-nums text-[12.5px] sm:text-[13.5px] font-semibold border border-[var(--disha-border-subtle)]"
                  {...props}
                >
                  {children}
                </code>
              );
            }
            return (
              <pre className="p-3.5 my-3 rounded-2xl bg-ink-900 dark:bg-[#06040D] text-[#F8F7FC] tabular-nums text-[12.5px] sm:text-[13px] leading-relaxed overflow-x-auto border border-ink-600/80 shadow-xs">
                <code className={codeClass} {...props}>
                  {children}
                </code>
              </pre>
            );
          },
          table: ({ node, children, ...props }) => (
            <div className="my-3 overflow-hidden rounded-2xl border border-[var(--disha-border-subtle)] bg-[var(--disha-bg-surface)]">
              <div className="overflow-x-auto w-full no-scrollbar">
                <table
                  className="w-full text-left text-[13px] sm:text-[13.5px] border-collapse min-w-[300px] tabular-nums"
                  {...props}
                >
                  {children}
                </table>
              </div>
            </div>
          ),
          thead: ({ node, children, ...props }) => (
            <thead
              className="bg-[var(--disha-bg-subtle)] text-disha-purple-deep dark:text-disha-purple-light border-b border-[var(--disha-border-subtle)]"
              {...props}
            >
              {children}
            </thead>
          ),
          tbody: ({ node, children, ...props }) => (
            <tbody className="divide-y divide-[var(--disha-border-subtle)]/70" {...props}>
              {children}
            </tbody>
          ),
          tr: ({ node, children, ...props }) => (
            <tr
              className="even:bg-[var(--disha-bg-subtle)]/40 transition-colors"
              {...props}
            >
              {children}
            </tr>
          ),
          th: ({ node, children, ...props }) => (
            <th
              className="px-3 py-2.5 font-semibold text-xs uppercase tracking-wider whitespace-nowrap"
              {...props}
            >
              {React.Children.map(children, renderContentWithMath)}
            </th>
          ),
          td: ({ node, children, ...props }) => (
            <td
              className="px-3 py-2.5 text-[13px] sm:text-[13.5px] text-[var(--disha-text-secondary)] leading-[1.55] align-top"
              {...props}
            >
              {React.Children.map(children, renderContentWithMath)}
            </td>
          ),
          hr: ({ node, ...props }) => (
            <hr className="disha-arch-divider my-3.5 border-0" {...props} />
          ),
          a: ({ node, href, children, ...props }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-disha-purple dark:text-disha-purple-light font-semibold underline decoration-disha-purple/40 dark:decoration-disha-purple-light/40 underline-offset-2 hover:text-disha-purple-deep dark:hover:text-white transition-colors"
              {...props}
            >
              {children}
            </a>
          ),
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
};

export const AIMessageRenderer = React.memo(AIMessageRendererInner);
