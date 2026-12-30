import React from "react";
import { FileText, Layers, Table as TableIcon, Maximize2, X, Loader2 } from "lucide-react";
import { RichText } from "./RichText";
import { sanitizeSvgContent } from "../utils/svgSanitizer";

interface Statement {
  label: string;
  body: string;
}

/**
 * StatementBlock: Renders statements cleanly using RichText.
 */
export const StatementBlock: React.FC<{ statements: string[] | Statement[] }> = ({ statements }) => {
  return (
    <div className="space-y-2.5 sm:space-y-3.5 my-3 sm:my-4 w-full">
      <div className="space-y-3 sm:space-y-4">
        {statements.map((stmt, idx) => {
          const rawBody = typeof stmt === "string" ? stmt : stmt.body;
          const body = rawBody.replace(/^(?:कथन|Statement|\d+)\s*\(?\d+\)?[\.\:\-\s]*\s*/i, "").trim();
          
          let label = typeof stmt === "string" ? `Statement ${idx + 1}` : stmt.label;
          if (label && !label.endsWith(":") && !label.endsWith("：")) {
            label += ":";
          }
          
          return (
            <div
              key={idx}
              className="bg-slate-100/70 dark:bg-ink-900/70 p-3 sm:p-3.5 rounded-xl flex flex-col gap-2"
            >
              <div className="flex items-center gap-2.5">
                <span className="shrink-0 px-2.5 py-0.5 rounded-lg bg-disha-purple-deep text-white font-bold text-xs">
                  {label}
                </span>
                <div className="h-[1px] flex-grow bg-slate-200 dark:bg-ink-600" />
              </div>
              <div className="text-[1.07rem] sm:text-lg text-slate-900 dark:text-slate-100 leading-[1.6] sm:leading-relaxed font-bold">
                <RichText text={body} enablePronunciation={true} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * MatchFollowingBlock: Renders Column 1 and Column 2 side-by-side using RichText.
 */
export const MatchFollowingBlock: React.FC<{
  listI?: string[];
  listII?: string[];
  leftTitle?: string;
  rightTitle?: string;
  rows?: { left: string; right: string }[];
}> = ({ listI = [], listII = [], leftTitle, rightTitle, rows: propRows }) => {
  const maxLen = Math.max(listI.length, listII.length);
  const rows = propRows || Array.from({ length: maxLen }, (_, i) => ({
    left: listI[i] || "",
    right: listII[i] || "",
  }));

  const lTitle = leftTitle || "LIST-I";
  const rTitle = rightTitle || "LIST-II";

  const getRoman = (num: number) => {
    const romans = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
    return romans[num - 1] || num.toString();
  };

  const splitBadgeAndText = (raw: string, fallbackBadge: string) => {
    const trimmed = String(raw || "").trim();
    // Require short label tokens (1-2 digits, single option letter, roman numeral, or Hindi letter)
    // and avoid splitting hyphenated words like "E-mail:" or years like "1947:" / "1857-क्रांति".
    const match = trimmed.match(/^(?:\(([0-9]{1,2}|[a-zA-Z]|i{1,3}|iv|v|vi{0,3}|I{1,3}|IV|V|VI{0,3}|[क-ङअ-द])\)|([0-9]{1,2}|[a-eA-E]|i{1,3}|iv|v|vi{0,3}|I{1,3}|IV|V|VI{0,3}|[क-ङअ-द])(?:[.):]|[-–]\s))\s*(.+)$/);
    if (match) {
      const badge = (match[1] || match[2] || fallbackBadge).trim();
      const body = (match[3] || "").trim();
      return { badge, body: body || trimmed };
    }
    return { badge: fallbackBadge, body: trimmed };
  };

  return (
    <div className="my-4 sm:my-6 w-full border border-slate-200 dark:border-ink-600 rounded-xl sm:rounded-3xl overflow-hidden bg-white dark:bg-[#0D1425] shadow-sm">
      <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800/60">
        <div className="bg-slate-50/80 dark:bg-ink-900/40 px-[0.675rem] sm:px-[1.125rem] py-[0.675rem] sm:py-[0.9rem] border-b border-slate-200 dark:border-ink-600 min-w-0">
          <span className="text-xs font-bold text-disha-purple dark:text-disha-purple-light flex items-center gap-1.5 sm:gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-disha-purple shrink-0" />
            <span className="whitespace-normal break-words [overflow-wrap:anywhere] leading-tight font-bold">{lTitle}</span>
          </span>
        </div>
        <div className="bg-slate-50/80 dark:bg-ink-900/40 px-[0.675rem] sm:px-[1.125rem] py-[0.675rem] sm:py-[0.9rem] border-b border-slate-200 dark:border-ink-600 min-w-0">
          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 sm:gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
            <span className="whitespace-normal break-words [overflow-wrap:anywhere] leading-tight font-bold">{rTitle}</span>
          </span>
        </div>

        {rows.map((row, idx) => {
          const leftParsed = splitBadgeAndText(row.left, String.fromCharCode(65 + idx));
          const rightParsed = splitBadgeAndText(row.right, String(idx + 1));
          return (
            <React.Fragment key={idx}>
              <div className={`px-[0.675rem] sm:px-[1.125rem] py-[0.7875rem] sm:py-[1.125rem] flex gap-2 sm:gap-3.5 items-start min-w-0 ${idx !== rows.length - 1 ? 'border-b border-slate-100 dark:border-ink-600' : ''}`}>
                <span className="shrink-0 min-w-[1.25rem] h-[1.25rem] sm:min-w-[1.45rem] sm:h-[1.45rem] px-1 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center text-xs font-bold tabular-nums border border-disha-purple/20 dark:border-disha-purple-light/30 mt-0.5">
                  {leftParsed.badge}
                </span>
                <div className="text-[1.02rem] sm:text-[1.15rem] font-bold text-slate-800 dark:text-slate-200 leading-relaxed break-words [overflow-wrap:anywhere] min-w-0 flex-1">
                  <RichText text={leftParsed.body} enablePronunciation={true} />
                </div>
              </div>
              <div className={`px-[0.675rem] sm:px-[1.125rem] py-[0.7875rem] sm:py-[1.125rem] flex gap-2 sm:gap-3.5 items-start min-w-0 ${idx !== rows.length - 1 ? 'border-b border-slate-100 dark:border-ink-600' : ''}`}>
                <span className="shrink-0 min-w-[1.25rem] h-[1.25rem] sm:min-w-[1.45rem] sm:h-[1.45rem] px-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center text-xs font-bold tabular-nums border border-emerald-100/50 dark:border-emerald-800/50 mt-0.5">
                  {rightParsed.badge || getRoman(idx + 1)}
                </span>
                <div className="text-[1.02rem] sm:text-[1.15rem] font-bold text-slate-800 dark:text-slate-200 leading-relaxed break-words [overflow-wrap:anywhere] min-w-0 flex-1">
                  <RichText text={rightParsed.body} enablePronunciation={true} />
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

/**
 * AssertionReasonBlock: Renders Assertion (A) and Reason (R) inline using RichText.
 */
export const AssertionReasonBlock: React.FC<{ assertion: string; reason: string }> = ({ assertion, reason }) => {
  const cleanA = assertion.replace(/^(?:अभिकथन|Assertion|कथन)?\s*\(?A\)?[\:\-\s]*/i, "").trim();
  const cleanR = reason.replace(/^(?:कारण|Reason)?\s*\(?R\)?[\:\-\s]*/i, "").trim();

  return (
    <div className="space-y-2.5 sm:space-y-3.5 my-2.5 sm:my-3 w-full">
      {cleanA && (
        <div className="text-[1.07rem] sm:text-lg text-slate-900 dark:text-slate-100 font-bold leading-[1.4] sm:leading-relaxed break-words">
          <span className="text-disha-purple dark:text-disha-purple-light font-semibold mr-2">Assertion (A):</span>
          <RichText text={cleanA} inline enablePronunciation={true} />
        </div>
      )}
      {cleanR && (
        <div className="text-[1.07rem] sm:text-lg text-slate-900 dark:text-slate-100 font-bold leading-[1.4] sm:leading-relaxed break-words">
          <span className="text-amber-700 dark:text-amber-400 font-semibold mr-2">Reason (R):</span>
          <RichText text={cleanR} inline enablePronunciation={true} />
        </div>
      )}
    </div>
  );
};

/**
 * PassageBlock: Renders passage text with RichText.
 */
export const PassageBlock: React.FC<{ passage: string; title?: string }> = ({ passage, title = "Reading Passage" }) => {
  return (
    <div className="my-4 sm:my-6 bg-slate-50 dark:bg-ink-900/50 border border-slate-200 dark:border-ink-600 rounded-2xl sm:rounded-[28px] p-[0.9rem] sm:p-[1.575rem]">
      <div className="flex items-center gap-2 mb-3 sm:mb-4">
        <FileText className="w-4 h-4 text-[var(--disha-text-muted)]" />
        <h3 className="text-xs font-bold text-slate-500 ">{title}</h3>
      </div>
      <div className="text-[1.07rem] sm:text-lg text-slate-800 dark:text-slate-200 leading-[1.5] sm:leading-relaxed border-l-4 border-disha-purple dark:border-disha-purple-light pl-3.5 sm:pl-4 py-0.5 sm:py-1 font-bold">
        <RichText text={passage} enablePronunciation={true} />
      </div>
    </div>
  );
};

/**
 * SequenceBlock: Renders items in sequence using RichText.
 */
export const SequenceBlock: React.FC<{ items: (string | { number?: number; text: string })[] }> = ({ items }) => {
  if (!items || items.length === 0) return null;

  return (
    <div className="space-y-2 sm:space-y-2.5 my-2.5 sm:my-3.5 w-full">
      <div className="text-xs font-bold text-disha-purple dark:text-disha-purple-light pb-0.5 flex items-center gap-1.5">
        <Layers className="w-3.5 h-3.5 text-disha-purple" />
        <span>Arrange in Sequence:</span>
      </div>
      <div className="flex flex-col gap-1.5 sm:gap-2">
        {items.map((item, idx) => {
          const rawText = typeof item === "string" ? item : item.text || "";
          const cleanText = rawText
            .replace(/^(?:(?:\*|\-|\•)\s*)?(?:(?:\d+|[IVX]+)[\.\)\:\-]|(?:\((\d+|[IVX]+)\)))\s*/i, "")
            .trim();
          const displayNumber = typeof item === "object" && item.number ? item.number : idx + 1;

          return (
            <div
              key={idx}
              className="bg-slate-100/70 dark:bg-ink-900/70 p-2.5 sm:p-3 rounded-xl flex items-start gap-2.5 sm:gap-3"
            >
              <span className="w-[1.35rem] h-[1.35rem] sm:w-[1.575rem] sm:h-[1.575rem] rounded-lg sm:rounded-xl bg-violet-50 dark:bg-violet-950/70 border border-violet-200/60 dark:border-violet-800/50 flex items-center justify-center text-xs font-bold text-disha-purple dark:text-disha-purple-light tabular-nums shrink-0 mt-0.5">
                {displayNumber}.
              </span>
              <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-[1.5] sm:leading-relaxed pt-0.5 flex-1 min-w-0">
                <RichText text={cleanText || rawText} enablePronunciation={true} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * DataTableBlock: Renders tabular data with horizontal scroll for mobile.
 */
export const DataTableBlock: React.FC<{ headers: string[]; rows: { cells: string[] }[] }> = ({ headers, rows }) => {
  return (
    <div className="my-4 sm:my-5 w-full overflow-hidden border border-[var(--disha-border-subtle)] dark:border-ink-600 rounded-2xl sm:rounded-3xl bg-white dark:bg-ink-900">
      <div className="bg-slate-50/80 dark:bg-ink-900/60 px-[0.7875rem] sm:px-[0.9rem] py-[0.45rem] border-b border-[var(--disha-border-subtle)] dark:border-ink-600 flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5 tabular-nums">
          <TableIcon className="w-3.5 h-3.5 text-teal-500" />
          <span>Data Table</span>
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[280px] sm:min-w-[360px]">
          <thead>
            <tr className="bg-slate-100/60 dark:bg-ink-900/40">
              {headers.map((h, i) => (
                <th key={i} className="px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs font-bold text-slate-700 dark:text-slate-300 border-b border-[var(--disha-border-subtle)] dark:border-ink-600">
                  <RichText text={h} inline />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {rows.map((row, ri) => (
              <tr key={ri} className="group hover:bg-slate-50/60 dark:hover:bg-slate-900/30 transition-colors">
                {row.cells.map((cell, ci) => (
                  <td key={ci} className="px-3.5 sm:px-4 py-2.5 sm:py-3 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-relaxed min-w-[90px] font-hindi">
                    <RichText text={cell} inline />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/**
 * ImageBlock: Renders an image or inline SVG with responsive constraints and zoom capability.
 */
export const ImageBlock: React.FC<{ url?: string; svgContent?: string; caption?: string }> = ({ url, svgContent, caption }) => {
  const [isZoomed, setIsZoomed] = React.useState(false);
  const [hasError, setHasError] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(!!url && !url.startsWith("data:") && !svgContent);

  const sanitizedSvg = React.useMemo(() => {
    if (!svgContent) return null;
    let clean = sanitizeSvgContent(svgContent);
    // Ensure preserveAspectRatio is set for better responsiveness if not present
    if (clean && !clean.includes("preserveAspectRatio")) {
      clean = clean.replace("<svg", '<svg preserveAspectRatio="xMidYMid meet"');
    }
    // Remove fixed width/height attributes only on the opening <svg> tag (keep nested rect/image/pattern dimensions)
    clean = clean.replace(/<svg\b[^>]*>/i, (openTag) =>
      openTag
        .replace(/\swidth=["'][^"']*["']/gi, "")
        .replace(/\sheight=["'][^"']*["']/gi, "")
    );
    return clean;
  }, [svgContent]);

  // Reset image loading/error state when url or svgContent changes
  React.useEffect(() => {
    if (sanitizedSvg) {
      setIsLoading(false);
      setHasError(false);
    } else {
      setIsLoading(!!url && !url.startsWith("data:"));
      setHasError(false);
    }
  }, [url, sanitizedSvg]);

  if (!url && !svgContent) return null;

  return (
    <div className="my-4 space-y-2 w-full">
      <div className="relative rounded-2xl overflow-hidden bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 group transition-ui min-h-[120px] flex items-center justify-center">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-100 dark:bg-ink-900 animate-pulse z-20">
            <Loader2 className="w-8 h-8 text-disha-purple/40 animate-spin" />
          </div>
        )}

        {hasError ? (
          <div className="flex flex-col items-center justify-center p-8 text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-ink-900/50 w-full h-full">
            <X className="w-8 h-8 mb-2 opacity-20" />
            <p className="text-xs font-bold text-center">Diagram Unavailable</p>
            <p className="text-xs mt-1 opacity-75 text-center">Failed to load visual resource.</p>
          </div>
        ) : (
          <div className="w-full h-full flex items-center justify-center relative">
            {sanitizedSvg ? (
              <button
                type="button"
                aria-label="Zoom question diagram"
                className="w-full h-auto max-h-[380px] flex items-center justify-center p-4 sm:p-6 cursor-zoom-in hover:brightness-95 transition-ui svg-container overflow-visible [&>svg]:max-w-full [&>svg]:h-auto [&>svg]:max-h-[350px] [&>svg]:w-auto [&>svg]:mx-auto [&>svg]:overflow-visible focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                onClick={() => setIsZoomed(true)}
                dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
              />
            ) : (
              <img 
                src={url} 
                alt={caption || "Exam Question Diagram — DishaPYQ"} 
                width={640}
                height={360}
                loading="lazy"
                decoding="async"
                className={`w-full h-auto max-h-[420px] object-contain mx-auto cursor-zoom-in hover:brightness-95 transition-ui duration-300 ${isLoading ? 'opacity-0' : 'opacity-100'}`}
                onLoad={() => setIsLoading(false)}
                onError={() => {
                  setHasError(true);
                  setIsLoading(false);
                }}
                onClick={() => setIsZoomed(true)}
                referrerPolicy="no-referrer"
              />
            )}
            
            {!isLoading && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsZoomed(true);
                }}
                className="absolute bottom-3 right-3 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/90 dark:bg-ink-900/90 text-slate-700 dark:text-slate-300 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-ui shadow-xs cursor-pointer z-10 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                title="View Full Size"
                aria-label="View Full Size"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>
      
      {caption && (
        <p className="text-center text-xs font-bold text-slate-500 dark:text-slate-400 italic px-4">
          {caption}
        </p>
      )}

      {/* Zoom Modal */}
      {isZoomed && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/90 cursor-zoom-out animate-in fade-in"
          onClick={() => setIsZoomed(false)}
        >
          <div className="relative max-w-5xl max-h-[90dvh] w-full flex flex-col items-center">
            <button
              type="button"
              aria-label="Close diagram zoom"
              className="absolute -top-12 right-0 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-white hover:text-slate-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              onClick={() => setIsZoomed(false)}
            >
              <X className="w-6 h-6" />
            </button>
            
            {sanitizedSvg ? (
              <div 
                className="max-h-[85dvh] w-full bg-white dark:bg-ink-900 p-4 rounded-xl shadow-2xl flex items-center justify-center overflow-auto [&>svg]:max-w-full [&>svg]:h-auto [&>svg]:max-h-[80dvh]"
                dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
              />
            ) : (
              <img 
                src={url} 
                alt={caption ? `${caption} (Enlarged)` : "Exam Question Diagram Enlarged — DishaPYQ"} 
                width={1024}
                height={768}
                loading="lazy"
                decoding="async"
                className="max-h-[85dvh] w-auto object-contain rounded-xl shadow-2xl"
              />
            )}

            {caption && (
              <p className="mt-4 text-white text-sm font-bold bg-black/40 px-4 py-2 rounded-full ">
                {caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
