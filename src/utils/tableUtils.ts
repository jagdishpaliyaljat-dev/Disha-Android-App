/**
 * Utility functions for table normalization and serialization.
 */

export function normalizeTable(data: any): any {
  if (!data || typeof data !== "object") return null;

  if (data.rowsJson && typeof data.rowsJson === "string") {
    try {
      const parsedRows = JSON.parse(data.rowsJson);
      return {
        caption: data.caption || undefined,
        headers: Array.isArray(data.headers) ? data.headers : [],
        rows: Array.isArray(parsedRows) ? parsedRows : [],
      };
    } catch {
      // ignore
    }
  }

  if (Array.isArray(data.rows)) {
    const rows = data.rows.map((r: any) => {
      if (Array.isArray(r)) return r;
      if (r && typeof r === "object" && Array.isArray(r.cells)) return r.cells;
      return [];
    });
    return {
      caption: data.caption || undefined,
      headers: Array.isArray(data.headers) ? data.headers : [],
      rows,
    };
  }

  return data;
}

export function serializeTable(data: any): any {
  if (!data || typeof data !== "object") return null;

  const caption = data.caption ? String(data.caption) : null;
  const headers = Array.isArray(data.headers) ? data.headers.map((h: any) => String(h ?? "")) : [];

  let rowsArray: string[][] = [];
  if (Array.isArray(data.rows)) {
    rowsArray = data.rows.map((r: any) => {
      if (Array.isArray(r)) return r.map((c: any) => String(c ?? ""));
      if (r && typeof r === "object" && Array.isArray(r.cells)) return r.cells.map((c: any) => String(c ?? ""));
      return [];
    });
  } else if (typeof data.rowsJson === "string") {
    try {
      rowsArray = JSON.parse(data.rowsJson);
    } catch {
      rowsArray = [];
    }
  }

  return {
    caption,
    headers,
    rowsJson: JSON.stringify(rowsArray),
    _serialized: true,
  };
}

export function sanitizePayload<T = any>(obj: T): T {
  if (obj === null || obj === undefined) {
    return null as any;
  }
  if (Array.isArray(obj)) {
    return obj
      .filter((item) => item !== undefined)
      .map((item) => {
        if (Array.isArray(item)) {
          return JSON.stringify(item);
        }
        return sanitizePayload(item);
      }) as any;
  }
  if (typeof obj === "object") {
    const cleaned: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (value === undefined) continue;
      if ((key === "table" || key === "tableData") && value && typeof value === "object") {
        cleaned[key] = serializeTable(value);
      } else {
        cleaned[key] = sanitizePayload(value);
      }
    }
    return cleaned as T;
  }
  return obj;
}

// Aliases for backward compatibility
export const normalizeTableFromFirestore = normalizeTable;
export const serializeTableForFirestore = serializeTable;
export const sanitizeFirestorePayload = sanitizePayload;
export const sanitizeData = sanitizePayload;

export interface ParsedStructuredTable {
  caption?: string;
  headers: string[];
  rows: string[][];
}

const SUPERSCRIPT_MAP: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
  "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "+": "⁺", "-": "⁻", "−": "⁻", "=": "⁼", "(": "⁽", ")": "⁾",
  "n": "ⁿ", "i": "ⁱ",
};

const SUBSCRIPT_MAP: Record<string, string> = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄",
  "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
  "+": "₊", "-": "₋", "−": "₋", "=": "₌", "(": "₍", ")": "₎",
  "a": "ₐ", "e": "ₑ", "h": "ₕ", "i": "ᵢ", "j": "ⱼ",
  "k": "ₖ", "l": "ₗ", "m": "ₘ", "n": "ₙ", "o": "ₒ",
  "p": "ₚ", "r": "ᵣ", "s": "ₛ", "t": "ₜ", "u": "ᵤ",
  "v": "ᵥ", "x": "ₓ",
};

/**
 * Converts HTML <sup>...</sup> and <sub>...</sub> into LaTeX math notation ($^{...}$ / $_{...}$)
 * when any character lacks a clean Unicode glyph, or Unicode superscripts/subscripts when all
 * characters map cleanly. Preserves powers like x<sup>1/2</sup> and 10<sup>-3</sup> losslessly.
 */
export function convertHtmlSupSubToText(html: string): string {
  if (!html) return "";
  return html
    .replace(/<sup\b[^>]*>([\s\S]*?)<\/sup>/gi, (_, inner) => {
      const clean = String(inner || "").replace(/<[^>]+>/g, "").trim();
      if (!clean) return "";
      if ([...clean].every((c) => SUPERSCRIPT_MAP[c] !== undefined)) {
        return [...clean].map((c) => SUPERSCRIPT_MAP[c]).join("");
      }
      return `$^{${clean}}$`;
    })
    .replace(/<sub\b[^>]*>([\s\S]*?)<\/sub>/gi, (_, inner) => {
      const clean = String(inner || "").replace(/<[^>]+>/g, "").trim();
      if (!clean) return "";
      if ([...clean].every((c) => SUBSCRIPT_MAP[c] !== undefined)) {
        return [...clean].map((c) => SUBSCRIPT_MAP[c]).join("");
      }
      return `$_{${clean}}$`;
    });
}

/**
 * Converts an HTML string cell into clean text while preserving <sup>, <sub>, and <br>.
 */
export function stripHtmlPreservingMath(raw: string): string {
  if (!raw) return "";
  return convertHtmlSupSubToText(raw)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .trim();
}

/**
 * Splits a Markdown pipe table row while ignoring escaped \| and pipes inside $...$ math delimiters.
 */
export function splitPipeTableRow(line: string): string[] {
  let clean = line.trim();
  if (clean.startsWith("|")) clean = clean.slice(1);
  if (clean.endsWith("|") && !clean.endsWith("\\|")) clean = clean.slice(0, -1);

  const cells: string[] = [];
  let current = "";
  let inMath = false;
  let escaped = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      if (i + 1 < clean.length && clean[i + 1] === "|") {
        current += "|";
        i++;
        continue;
      }
      escaped = true;
      current += ch;
      continue;
    }
    if (ch === "$") {
      inMath = !inMath;
      current += ch;
      continue;
    }
    if (ch === "|" && !inMath) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Checks whether a single line is a Markdown table separator row like |---|:---:|---:|.
 */
export function isPipeTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("-") || !trimmed.includes("|")) return false;
  return /^\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(trimmed);
}

/**
 * Checks whether a line looks like a real Markdown table row rather than a math absolute-value expression.
 */
export function isLikelyPipeTableLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.includes("|")) return false;
  if (isPipeTableSeparatorLine(trimmed)) return true;

  // Strip $...$ blocks before counting table pipes so |x - 2| inside math doesn't look like a table
  const withoutMath = trimmed.replace(/\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+?\$/g, "MATH");
  const pipeCount = (withoutMath.match(/(?<!\\)\|/g) || []).length;
  if (pipeCount === 0) return false;

  // Skip single math absolute-value expressions like |x - 2| < 5
  if (pipeCount === 2 && /^\s*\|[^|]+\|\s*(?:[<>=\+\-\*\/]|\\le|\\ge|\\ne)/i.test(withoutMath)) {
    return false;
  }
  return trimmed.startsWith("|") || withoutMath.includes(" | ") || pipeCount >= 2;
}

/**
 * Parses a LaTeX \begin{tabular}{...} ... \end{tabular} block into structured headers and rows.
 */
export function parseLatexTabular(latex: string): ParsedStructuredTable | null {
  if (!latex) return null;
  const match = latex.match(/\\begin\{tabular\}(?:\[[^\]]*\])?\{[^}]*\}([\s\S]*?)\\end\{tabular\}/i);
  if (!match) return null;

  let body = match[1]
    .replace(/\\hline/gi, "")
    .replace(/\\cline\{[^}]*\}/gi, "")
    .replace(/\\(?:toprule|midrule|bottomrule|cmidrule(?:\([^)]*\))?\{[^}]*\})/gi, "")
    .replace(/\\multicolumn\{\d+\}\{[^}]*\}\{([^}]*)\}/gi, "$1")
    .trim();

  if (!body) return null;

  const rawRows = body
    .split(/\\\\(?:\s*\[[^\]]*\])?/)
    .map((r) => r.trim())
    .filter((r) => r.length > 0);

  if (rawRows.length < 2) return null;

  const parsedRows = rawRows
    .map((row) => {
      const cells: string[] = [];
      let current = "";
      let braceDepth = 0;
      let inMath = false;
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === "\\" && i + 1 < row.length && row[i + 1] === "&") {
          current += "&";
          i++;
          continue;
        }
        if (ch === "$" && (i === 0 || row[i - 1] !== "\\")) {
          inMath = !inMath;
        } else if (ch === "{") {
          braceDepth++;
        } else if (ch === "}" && braceDepth > 0) {
          braceDepth--;
        } else if (ch === "&" && braceDepth === 0 && !inMath) {
          cells.push(current.trim());
          current = "";
          continue;
        }
        current += ch;
      }
      cells.push(current.trim());
      return cells;
    })
    .filter((cells) => cells.length >= 2);

  if (parsedRows.length < 2) return null;

  // Normalize row lengths to match max column count
  const maxCols = Math.max(...parsedRows.map((r) => r.length));
  const padded = parsedRows.map((r) =>
    r.length < maxCols ? [...r, ...Array(maxCols - r.length).fill("")] : r
  );

  return {
    headers: padded[0],
    rows: padded.slice(1),
  };
}

/**
 * Normalizes a LaTeX math expression before handing it to KaTeX:
 * - Escapes bare `%` so `$25%$` renders `%` instead of starting a LaTeX comment.
 * - Converts `\begin{tabular}{...}` to `\begin{array}{...}` inside math mode when encountered.
 */
export function prepareMathForKaTeX(expr: string): string {
  if (!expr) return "";
  let out = expr.trim();
  // Escape unescaped % (not preceded by odd number of backslashes)
  out = out.replace(/(\\*)(%)/g, (_m, slashes: string, pct: string) => {
    return slashes.length % 2 === 1 ? slashes + pct : slashes + "\\" + pct;
  });
  // KaTeX doesn't support tabular directly; convert to array
  if (/\\begin\{tabular\}/i.test(out)) {
    out = out
      .replace(/\\begin\{tabular\}(?:\[[^\]]*\])?/gi, "\\begin{array}")
      .replace(/\\end\{tabular\}/gi, "\\end{array}");
  }
  return out;
}

