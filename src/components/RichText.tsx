import React from "react";
import DOMPurify from 'dompurify';
import katex from 'katex';
import { Ruler } from 'lucide-react';
import 'katex/dist/contrib/mhchem.min.js';

import {
  isEligibleEnglishWord,
  playBritishPronunciation,
  subscribePronunciation,
} from "../services/britishPronunciationService";
import {
  isLikelyPipeTableLine,
  isPipeTableSeparatorLine,
  parseLatexTabular,
  ParsedStructuredTable,
  prepareMathForKaTeX,
  splitPipeTableRow,
} from "../utils/tableUtils";

export interface RichTextProps {
  text?: string;
  content?: string;
  className?: string;
  inline?: boolean;
  enablePronunciation?: boolean;
}

const KATEX_SANITIZE_CONFIG = {
  USE_PROFILES: { html: true, mathMl: true, svg: true },
  ADD_TAGS: [
    'semantics', 'annotation', 'mrow', 'mi', 'mn', 'mo', 'mfrac', 'msup', 'msub',
    'msubsup', 'msqrt', 'mroot', 'mtable', 'mtr', 'mtd', 'mtext', 'mspace',
    'mpadded', 'mstyle', 'mover', 'munder', 'munderover', 'mfenced', 'menclose',
    'mphantom', 'mlabeledtr',
  ],
  ADD_ATTR: [
    'encoding', 'xmlns', 'display', 'mathvariant', 'stretchy', 'fence',
    'separator', 'lspace', 'rspace', 'columnalign', 'rowalign', 'columnspacing',
    'rowspacing', 'columnlines', 'rowlines', 'frame', 'aria-hidden', 'style',
    'viewBox', 'preserveAspectRatio', 'd', 'fill', 'stroke', 'stroke-width',
    'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'r', 'cx', 'cy',
    'minsize', 'maxsize', 'accent', 'accentunder', 'scriptlevel', 'displaystyle',
    'columnspan', 'rowspan', 'form', 'symmetric', 'movablelimits', 'largeop',
  ],
};

const PronounceableWord: React.FC<{ word: string }> = React.memo(({ word }) => {
  const [isPlaying, setIsPlaying] = React.useState(false);

  React.useEffect(() => {
    return subscribePronunciation((current) => {
      setIsPlaying(Boolean(current && current.toLowerCase() === word.toLowerCase()));
    });
  }, [word]);

  return (
    <span
      onClick={(e) => {
        e.stopPropagation();
        playBritishPronunciation(word);
      }}
      className={`inline cursor-pointer select-text transition-colors duration-150 ${
        isPlaying
          ? 'text-disha-purple dark:text-disha-purple-light font-semibold underline decoration-disha-purple/80 underline-offset-2'
          : 'hover:text-disha-purple dark:hover:text-disha-purple-light hover:underline hover:decoration-disha-purple/60 underline-offset-2'
      }`}
      title={`Tap to listen: ${word} (British English)`}
    >
      {word}
    </span>
  );
});

interface Segment {
  type: 'text' | 'inline-math' | 'display-math' | 'image' | 'sup' | 'sub' | 'table';
  content: string;
  tableData?: ParsedStructuredTable;
}

/**
 * Checks if a `$...$` candidate is actually two currency values in prose
 * (e.g., "मूल्य $10 और दूसरी का $20 है" -> inner "$10 और दूसरी का $").
 */
function isLikelyCurrencySpan(inner: string, nextChar: string): boolean {
  if (!inner) return true;
  // Contains LaTeX commands, braces, carets, underscores, or math operators -> definitely math
  if (/[\\^_{}=<>±×÷√∑∫≤≥≠≈]/.test(inner)) return false;
  // Opening `$` followed by space or closing `$` preceded by space -> not LaTeX inline math
  if (/^\s/.test(inner) || /\s$/.test(inner)) return true;
  // Starts with digits and contains multi-word prose (e.g. "10 और दूसरी का ")
  if (/^\d+(?:\.\d+)?\s+[a-zA-Z\u0900-\u097F]{2,}/.test(inner)) return true;
  // Ends with space or prose followed immediately by a digit (currency "$20")
  if (/\s$/.test(inner) && /\d/.test(nextChar)) return true;
  return false;
}

/**
 * Splits plain text into inline segments while supporting:
 * - $$...$$, \[...\], \(...\), and $...$ (escaped \$ safe, currency safe, multi-line env safe)
 * - Bare LaTeX display environments (\begin{array|tabular|matrix|...}...\end{...})
 * - Safe HTML <sup>...</sup> and <sub>...</sub>
 * - Image/diagram placeholders ([image:...], [diagram:...], [चित्र:...])
 */
function parseInlineRichTextSegments(rawText: string): Segment[] {
  if (!rawText) return [];

  const segments: Segment[] = [];
  let index = 0;

  // Ordered matching scanner so escaped \$, currency pairs, and multi-line environments are handled deterministically.
  const tokenRegex = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\\begin\{(array|tabular|matrix|pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix|cases|aligned|align\*?|equation\*?|gather\*?)\}[\s\S]*?\\end\{\2\}|<(sup|sub)\b[^>]*>([\s\S]*?)<\/\3>|\[(?:image|diagram|चित्र)\s*[:：]\s*[\s\S]+?\]|(?<!\\)\$(?!\$))/gi;

  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(rawText)) !== null) {
    if (match.index > index) {
      segments.push({
        type: 'text',
        content: rawText.slice(index, match.index),
      });
    }

    const matchedStr = match[0];

    if (matchedStr === '$') {
      // Find matching unescaped closing `$`
      const searchStart = match.index + 1;
      let closeIdx = -1;
      let hasBeginEnv = false;
      for (let i = searchStart; i < rawText.length; i++) {
        const ch = rawText[i];
        if (ch === '\\') {
          if (rawText.slice(i, i + 7) === '\\begin{') hasBeginEnv = true;
          i++;
          continue;
        }
        if (ch === '\n' && !hasBeginEnv) {
          break;
        }
        if (ch === '$') {
          if (rawText[i + 1] === '$') break;
          closeIdx = i;
          break;
        }
      }

      if (closeIdx > searchStart) {
        const inner = rawText.slice(searchStart, closeIdx);
        const nextChar = rawText[closeIdx + 1] || '';
        if (!isLikelyCurrencySpan(inner, nextChar)) {
          segments.push({ type: 'inline-math', content: inner });
          index = closeIdx + 1;
          tokenRegex.lastIndex = index;
          continue;
        }
      }

      // Treat stray / currency `$` as plain text
      segments.push({ type: 'text', content: '$' });
      index = match.index + 1;
      continue;
    }

    if (matchedStr.startsWith('$$') && matchedStr.endsWith('$$')) {
      segments.push({ type: 'display-math', content: matchedStr.slice(2, -2) });
    } else if (matchedStr.startsWith('\\[') && matchedStr.endsWith('\\]')) {
      segments.push({ type: 'display-math', content: matchedStr.slice(2, -2) });
    } else if (matchedStr.startsWith('\\(') && matchedStr.endsWith('\\)')) {
      segments.push({ type: 'inline-math', content: matchedStr.slice(2, -2) });
    } else if (/^\\begin\{/i.test(matchedStr)) {
      if (/^\\begin\{tabular\}/i.test(matchedStr)) {
        const parsedTable = parseLatexTabular(matchedStr);
        if (parsedTable) {
          segments.push({ type: 'table', content: matchedStr, tableData: parsedTable });
        } else {
          segments.push({ type: 'display-math', content: matchedStr });
        }
      } else {
        segments.push({ type: 'display-math', content: matchedStr });
      }
    } else if (match[3]) {
      const tag = match[3].toLowerCase();
      segments.push({
        type: tag === 'sup' ? 'sup' : 'sub',
        content: (match[4] || '').replace(/<[^>]+>/g, ''),
      });
    } else if (/^\[(?:image|diagram|चित्र)/i.test(matchedStr)) {
      const colonIndex = matchedStr.indexOf(':') !== -1 ? matchedStr.indexOf(':') : matchedStr.indexOf('：');
      segments.push({
        type: 'image',
        content: matchedStr.slice(colonIndex + 1, -1).trim(),
      });
    }

    index = match.index + matchedStr.length;
  }

  if (index < rawText.length) {
    segments.push({
      type: 'text',
      content: rawText.slice(index),
    });
  }

  // Merge adjacent plain text segments (e.g. stray currency `$` + `10 और...`)
  const merged: Segment[] = [];
  for (const seg of segments) {
    if (seg.type === 'text' && merged.length > 0 && merged[merged.length - 1].type === 'text') {
      merged[merged.length - 1].content += seg.content;
    } else {
      merged.push(seg);
    }
  }
  return merged;
}

/**
 * Extracts embedded Markdown pipe tables in block mode so explanations/questions
 * that still carry pipe tables render cleanly instead of showing raw `|` lines.
 */
function parseRichTextSegments(rawText: string, inline: boolean): Segment[] {
  if (!rawText) return [];
  if (inline || !rawText.includes('|') || !rawText.includes('\n')) {
    return parseInlineRichTextSegments(rawText);
  }

  const lines = rawText.split('\n');
  const out: Segment[] = [];
  let textBuffer: string[] = [];

  const flushText = () => {
    if (textBuffer.length === 0) return;
    const chunk = textBuffer.join('\n');
    textBuffer = [];
    out.push(...parseInlineRichTextSegments(chunk));
  };

  let i = 0;
  while (i < lines.length) {
    if (isLikelyPipeTableLine(lines[i])) {
      let end = i;
      const blockLines: string[] = [];
      while (end < lines.length && isLikelyPipeTableLine(lines[end])) {
        blockLines.push(lines[end]);
        end++;
      }

      const dataRows = blockLines
        .filter((l) => !isPipeTableSeparatorLine(l))
        .map((l) => splitPipeTableRow(l))
        .filter((cells) => cells.length >= 2);

      const hasSeparator = blockLines.some((l) => isPipeTableSeparatorLine(l));
      if (dataRows.length >= 2 && (hasSeparator || dataRows.every((r) => r.length === dataRows[0].length))) {
        flushText();
        out.push({
          type: 'table',
          content: blockLines.join('\n'),
          tableData: {
            headers: dataRows[0],
            rows: dataRows.slice(1),
          },
        });
        i = end;
        continue;
      }
    }

    textBuffer.push(lines[i]);
    i++;
  }

  flushText();
  return out;
}

/**
 * Strips backslash from escaped currency dollars (`\$100` -> `$100`) only in plain text segments.
 */
function unescapePlainText(text: string): string {
  return text.includes('\\$') ? text.replace(/\\\$/g, '$') : text;
}

export const RichText: React.FC<RichTextProps> = React.memo(({
  text,
  content,
  className = '',
  inline = false,
  enablePronunciation = true,
}) => {
  const targetText = content || text || "";
  const segments = React.useMemo(
    () => parseRichTextSegments(targetText, inline),
    [targetText, inline]
  );
  if (!targetText) return null;

  const renderKaTeX = (math: string, displayMode: boolean) => {
    const prepared = prepareMathForKaTeX(math);
    if (!prepared) return null;
    try {
      const rendered = katex.renderToString(prepared, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
      });
      const html = DOMPurify.sanitize(rendered, KATEX_SANITIZE_CONFIG);
      return <span dangerouslySetInnerHTML={{ __html: html }} />;
    } catch {
      return <span>{math}</span>;
    }
  };

  const renderPlainText = (plain: string, key: number) => {
    const display = unescapePlainText(plain);
    if (!enablePronunciation) {
      return <span key={key}>{display}</span>;
    }
    const tokens = display.split(/([a-zA-Z]+(?:['’-][a-zA-Z]+)*)/g);
    return (
      <span key={key}>
        {tokens.map((token, tIdx) => {
          if (!token) return null;
          if (isEligibleEnglishWord(token)) {
            return <PronounceableWord key={tIdx} word={token} />;
          }
          return <span key={tIdx}>{token}</span>;
        })}
      </span>
    );
  };

  const WrapperTag = inline ? 'span' : 'div';

  return (
    <WrapperTag
      className={`rich-text-container math-content-container ${
        inline ? 'inline' : 'block'
      } whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${className}`}
    >
      {segments.map((segment, idx) => {
        if (segment.type === 'text') {
          return renderPlainText(segment.content, idx);
        }
        if (segment.type === 'sup') {
          return (
            <sup key={idx} className="text-[0.72em] leading-none align-super font-semibold">
              {segment.content}
            </sup>
          );
        }
        if (segment.type === 'sub') {
          return (
            <sub key={idx} className="text-[0.72em] leading-none align-sub font-semibold">
              {segment.content}
            </sub>
          );
        }
        if (segment.type === 'display-math') {
          return (
            <span key={idx} className="katex-math-display">
              {renderKaTeX(segment.content, true)}
            </span>
          );
        }
        if (segment.type === 'inline-math') {
          return (
            <span key={idx} className="katex-math-inline">
              {renderKaTeX(segment.content, false)}
            </span>
          );
        }
        if (segment.type === 'table' && segment.tableData) {
          return (
            <span key={idx} className="block my-2.5 w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 whitespace-normal">
              <table className="w-full min-w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-700">
                    {segment.tableData.headers.map((headerText, hIdx) => (
                      <th
                        key={hIdx}
                        className="px-3 py-2 font-bold border-r last:border-r-0 border-slate-200 dark:border-slate-700 min-w-[64px]"
                      >
                        <RichText text={headerText} inline enablePronunciation={false} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {segment.tableData.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className={
                        rIdx % 2 === 0
                          ? 'bg-white dark:bg-slate-900/90'
                          : 'bg-slate-50/60 dark:bg-slate-900/40'
                      }
                    >
                      {row.map((cellText, cIdx) => (
                        <td
                          key={cIdx}
                          className="px-3 py-2 border-r last:border-r-0 border-slate-200/80 dark:border-slate-800 min-w-[64px] align-middle"
                        >
                          <RichText text={cellText} inline enablePronunciation={false} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </span>
          );
        }
        if (segment.type === 'image') {
          const isUrl =
            segment.content.startsWith('http') ||
            segment.content.startsWith('data:image') ||
            segment.content.startsWith('/api/diagrams') ||
            segment.content.startsWith('/');
          return (
            <div key={idx} className="my-3 sm:my-4 whitespace-normal">
              {isUrl ? (
                <div className="relative group rounded-2xl overflow-hidden bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2 max-w-md mx-auto shadow-xs min-h-[140px] flex items-center justify-center">
                  <img
                    src={segment.content}
                    alt="Question Diagram"
                    width={448}
                    height={260}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-auto max-h-[320px] object-contain mx-auto transition-transform group-hover:scale-[1.02]"
                    onError={(e) => {
                      (e.currentTarget as HTMLElement).style.display = 'none';
                      const parent = e.currentTarget.parentElement;
                      if (parent) {
                        parent.innerHTML = `<div class="p-3 text-center text-xs text-rose-500 font-bold">Diagram image failed to load</div>`;
                      }
                    }}
                  />
                </div>
              ) : (
                <div className="p-3 sm:p-4 border border-disha-purple/20 dark:border-disha-purple-light/30 rounded-2xl bg-disha-purple/5 dark:bg-disha-purple/10 flex flex-col gap-1.5 shadow-2xs">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-disha-purple text-white font-bold text-[12px]">
                      <Ruler className="w-3 h-3" aria-hidden="true" /> Diagram
                    </span>
                  </div>
                  <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 leading-relaxed">
                    {segment.content}
                  </span>
                </div>
              )}
            </div>
          );
        }
        return null;
      })}
    </WrapperTag>
  );
});

export default RichText;

