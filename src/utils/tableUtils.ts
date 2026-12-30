/**
 * Utility functions for table normalization and serialization.
 */

export interface NormalizedTable {
  caption?: string;
  headers: string[];
  rows: unknown[][];
}

export interface SerializedTable {
  caption: string | null;
  headers: string[];
  rowsJson: string;
  _serialized: true;
}

type RecordLike = Record<string, unknown>;

function isRecord(value: unknown): value is RecordLike {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function normalizeTable(data: unknown): NormalizedTable | null {
  if (!isRecord(data)) return null;

  if (data.rowsJson && typeof data.rowsJson === "string") {
    try {
      const parsedRows = JSON.parse(data.rowsJson);
      return {
        caption: typeof data.caption === "string" && data.caption ? data.caption : undefined,
        headers: Array.isArray(data.headers) ? data.headers.map((h) => String(h ?? "")) : [],
        rows: Array.isArray(parsedRows)
          ? parsedRows.map((r) => (Array.isArray(r) ? r : isRecord(r) && Array.isArray(r.cells) ? r.cells : []))
          : [],
      };
    } catch {
      // ignore
    }
  }

  if (Array.isArray(data.rows)) {
    const rows: unknown[][] = data.rows.map((r: unknown) => {
      if (Array.isArray(r)) return r;
      if (isRecord(r) && Array.isArray(r.cells)) return r.cells;
      return [];
    });
    return {
      caption: typeof data.caption === "string" && data.caption ? data.caption : undefined,
      headers: Array.isArray(data.headers) ? data.headers.map((h) => String(h ?? "")) : [],
      rows,
    };
  }

  return null;
}

export function serializeTable(data: unknown): SerializedTable | null {
  if (!isRecord(data)) return null;

  const caption = data.caption ? String(data.caption) : null;
  const headers = Array.isArray(data.headers) ? data.headers.map((h) => String(h ?? "")) : [];

  let rowsArray: string[][] = [];
  if (Array.isArray(data.rows)) {
    rowsArray = data.rows.map((r: unknown) => {
      if (Array.isArray(r)) return r.map((c) => String(c ?? ""));
      if (isRecord(r) && Array.isArray(r.cells)) return r.cells.map((c) => String(c ?? ""));
      return [];
    });
  } else if (typeof data.rowsJson === "string") {
    try {
      const parsed = JSON.parse(data.rowsJson);
      rowsArray = Array.isArray(parsed)
        ? parsed.map((r: unknown) => (Array.isArray(r) ? r.map((c) => String(c ?? "")) : []))
        : [];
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

export function sanitizePayload<T = unknown>(obj: T): T {
  if (obj === null || obj === undefined) {
    return null as T;
  }
  if (Array.isArray(obj)) {
    return obj
      .filter((item) => item !== undefined)
      .map((item) => {
        if (Array.isArray(item)) {
          return JSON.stringify(item);
        }
        return sanitizePayload(item);
      }) as unknown as T;
  }
  if (typeof obj === "object") {
    const cleaned: Record<string, unknown> = {};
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

// ─────────────────────────────────────────────────────────────────────────────
// Match-the-Following (सूची-I / सूची-II) Canonical Helpers
// ─────────────────────────────────────────────────────────────────────────────

export interface MatchTableRow {
  left: string;
  right: string;
}

export interface ResolvedMatchTable {
  leftTitle: string;
  rightTitle: string;
  rows: MatchTableRow[];
}

export interface GenericTableData {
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

const MATCH_PROMPT_RE =
  /सूची\s*[-–—]?\s*(?:I|1)\b|सुमेलित\s*(?:कीजि(?:ये|ए)|करें|करना)|स्तम्भ\s*[-–—]?\s*(?:I|1|A)\b|स्तंभ\s*[-–—]?\s*(?:I|1|A)\b|List\s*[-–—]?\s*(?:I|1)\b|Match\s+(?:the\s+following|List|Column)/i;

const MATCH_BOTH_LISTS_RE =
  /(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–—]?\s*(?:I|1)\b[\s\S]*(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–—]?\s*(?:II|2)\b/i;

const CODE_HEADER_RE =
  /(?:कूट|कोड|Codes?)\s*[:：\-–]?\s*(?:\n|\s)*[A-D]\s+[A-D]/i;

const HAS_INLINE_LIST_ITEMS_RE =
  /(?:\([a-dA-D]\)|[a-dA-D][.)])\s*[^\s]{2,}[\s\S]{0,800}(?:\((?:[iIvV]+|[1-4])\)|(?:[iIvV]+|[1-4])[.)])\s*[^\s]{1,}|\(\s*1\s*\)\s*[^\s]{2,}[\s\S]{0,400}\(\s*2\s*\)\s*[^\s]{2,}[\s\S]{0,800}(?:\(\s*(?:[a-dA-D]|[iIvV]+)\s*\)|[a-dA-D][.)]\s*[^\s]{2,})|\(\s*i\s*\)\s*[^\s]{2,}[\s\S]{0,400}\(\s*ii\s*\)\s*[^\s]{2,}[\s\S]{0,800}\(\s*1\s*\)\s*[^\s]{2,}/i;

/**
 * Normalizes a generic table object (including serialized rowsJson and {cells} rows).
 */
export function normalizeGenericTable(raw: unknown): GenericTableData | null {
  const norm = normalizeTable(raw);
  if (!norm) return null;

  let headers = Array.isArray(norm.headers)
    ? norm.headers.map((h) => String(h ?? "").trim())
    : [];
  let rows: string[][] = Array.isArray(norm.rows)
    ? norm.rows
        .map((r: unknown) => {
          if (Array.isArray(r)) return r.map((c) => String(c ?? "").trim());
          if (isRecord(r) && Array.isArray(r.cells)) {
            return r.cells.map((c) => String(c ?? "").trim());
          }
          return [];
        })
        .filter((r: string[]) => r.some((cell) => cell.length > 0))
    : [];

  if (headers.length === 0 && rows.length > 1) {
    headers = rows[0];
    rows = rows.slice(1);
  }

  if (headers.length === 0 && rows.length === 0) return null;
  if (rows.length === 0) return null;

  return {
    ...(norm.caption ? { caption: String(norm.caption).trim() } : {}),
    headers,
    rows,
  };
}

/**
 * Converts a 2-column table into a MatchFollowing table when it represents
 * a Match-the-Following question or uses List-I/List-II column headers.
 */
export function convertTwoColTableToMatchTable(
  rawTable: unknown,
  isMatchPrompt = false
): ResolvedMatchTable | null {
  const table = normalizeGenericTable(rawTable);
  if (!table || table.rows.length < 2) return null;

  const colCount = Math.max(
    table.headers.length,
    ...table.rows.map((r) => r.length)
  );
  if (colCount !== 2) return null;

  const h0 = table.headers[0] || "";
  const h1 = table.headers[1] || "";
  const headersLookLikeLists =
    /सूची|स्तम्भ|स्तंभ|खण्ड|List|Column/i.test(h0) ||
    /सूची|स्तम्भ|स्तंभ|खण्ड|List|Column/i.test(h1);

  if (!isMatchPrompt && !headersLookLikeLists) return null;

  const rows: MatchTableRow[] = table.rows
    .map((r) => ({
      left: String(r[0] ?? "").trim(),
      right: String(r[1] ?? "").trim(),
    }))
    .filter((r) => r.left.length > 0 || r.right.length > 0);

  if (rows.length < 2) return null;

  return {
    leftTitle: h0 || "सूची-I",
    rightTitle: h1 || "सूची-II",
    rows,
  };
}

/**
 * Resolves ANY historical match-table representation on a question/draft into
 * one canonical ResolvedMatchTable:
 *   1. matchTable.rows (or matchTable.pairs / matchTable.rowsJson)
 *   2. matchData.{listI, listII}
 *   3. pairData: { left, right }[]
 *   4. 2-column table / tableData on a match-following question
 */
export function resolveMatchTable(question: unknown): ResolvedMatchTable | null {
  if (!isRecord(question)) return null;

  const mt = question.matchTable ?? question.match_table;
  if (isRecord(mt)) {
    let rawRows: unknown[] = [];
    if (Array.isArray(mt.rows)) rawRows = mt.rows;
    else if (Array.isArray(mt.pairs)) rawRows = mt.pairs;
    else if (typeof mt.rowsJson === "string") {
      try {
        const parsed = JSON.parse(mt.rowsJson);
        if (Array.isArray(parsed)) rawRows = parsed;
      } catch {
        rawRows = [];
      }
    }

    const rows: MatchTableRow[] = rawRows
      .map((r: unknown) => {
        if (Array.isArray(r) && r.length >= 2) {
          return { left: String(r[0] ?? "").trim(), right: String(r[1] ?? "").trim() };
        }
        if (isRecord(r)) {
          const left = String(r.left ?? r.col1 ?? r.listI ?? r.list1 ?? "").trim();
          const right = String(r.right ?? r.col2 ?? r.listII ?? r.list2 ?? "").trim();
          return { left, right };
        }
        return { left: "", right: "" };
      })
      .filter((r) => r.left.length > 0 || r.right.length > 0);

    if (rows.length > 0) {
      return {
        leftTitle: String(mt.leftTitle ?? mt.listITitle ?? "सूची-I").trim() || "सूची-I",
        rightTitle: String(mt.rightTitle ?? mt.listIITitle ?? "सूची-II").trim() || "सूची-II",
        rows,
      };
    }

    if (Array.isArray(mt.listI) || Array.isArray(mt.listII)) {
      const listI: string[] = Array.isArray(mt.listI) ? mt.listI.map((x) => String(x ?? "").trim()) : [];
      const listII: string[] = Array.isArray(mt.listII) ? mt.listII.map((x) => String(x ?? "").trim()) : [];
      const maxLen = Math.max(listI.length, listII.length);
      if (maxLen > 0) {
        return {
          leftTitle: String(mt.leftTitle ?? "सूची-I").trim() || "सूची-I",
          rightTitle: String(mt.rightTitle ?? "सूची-II").trim() || "सूची-II",
          rows: Array.from({ length: maxLen }, (_, i) => ({
            left: listI[i] || "",
            right: listII[i] || "",
          })),
        };
      }
    }
  }

  const md = question.matchData ?? question.match_data;
  if (isRecord(md)) {
    const listI: string[] = Array.isArray(md.listI) ? md.listI.map((x) => String(x ?? "").trim()) : [];
    const listII: string[] = Array.isArray(md.listII) ? md.listII.map((x) => String(x ?? "").trim()) : [];
    const maxLen = Math.max(listI.length, listII.length);
    if (maxLen > 0) {
      return {
        leftTitle: String(md.leftTitle ?? md.listITitle ?? "सूची-I").trim() || "सूची-I",
        rightTitle: String(md.rightTitle ?? md.listIITitle ?? "सूची-II").trim() || "सूची-II",
        rows: Array.from({ length: maxLen }, (_, i) => ({
          left: listI[i] || "",
          right: listII[i] || "",
        })),
      };
    }
  }

  const list1 = question.list1;
  const list2 = question.list2;
  if (Array.isArray(list1) && Array.isArray(list2)) {
    const maxLen = Math.max(list1.length, list2.length);
    if (maxLen > 0) {
      return {
        leftTitle: String(question.leftTitle ?? "सूची-I").trim() || "सूची-I",
        rightTitle: String(question.rightTitle ?? "सूची-II").trim() || "सूची-II",
        rows: Array.from({ length: maxLen }, (_, i) => ({
          left: String(list1[i] ?? "").trim(),
          right: String(list2[i] ?? "").trim(),
        })),
      };
    }
  }

  if (Array.isArray(question.pairData) && question.pairData.length > 0) {
    const rows = question.pairData
      .map((p: unknown) => ({
        left: isRecord(p) ? String(p.left ?? "").trim() : "",
        right: isRecord(p) ? String(p.right ?? "").trim() : "",
      }))
      .filter((r: MatchTableRow) => r.left.length > 0 || r.right.length > 0);
    if (rows.length > 0) {
      return { leftTitle: "सूची-I", rightTitle: "सूची-II", rows };
    }
  }

  const rawText = String(question.text ?? question.question ?? "");
  const isMatchPrompt =
    MATCH_PROMPT_RE.test(rawText) ||
    /match/i.test(String(question.questionType ?? question.type ?? ""));

  const rawTable = question.table ?? question.tableData ?? question.table_data;
  if (rawTable && isMatchPrompt) {
    const converted = convertTwoColTableToMatchTable(rawTable, true);
    if (converted) return converted;
  }

  return null;
}

/**
 * Serializes a ResolvedMatchTable as a clean Markdown pipe table.
 * Used as a lossless fallback when syncing to DB schemas lacking `match_table`.
 */
export function serializeMatchTableToMarkdown(mt: ResolvedMatchTable): string {
  const esc = (s: string) => String(s ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
  const header = `| ${esc(mt.leftTitle || "सूची-I")} | ${esc(mt.rightTitle || "सूची-II")} |`;
  const divider = `| --- | --- |`;
  const body = mt.rows.map((r) => `| ${esc(r.left)} | ${esc(r.right)} |`);
  return [header, divider, ...body].join("\n");
}

/**
 * Serializes a generic table as a clean Markdown pipe table.
 */
export function serializeTableToMarkdown(rawTable: unknown): string | null {
  const t = normalizeGenericTable(rawTable);
  if (!t) return null;
  const esc = (s: string) => String(s ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
  const colCount = Math.max(t.headers.length, ...t.rows.map((r) => r.length));
  if (colCount === 0) return null;
  const headers = Array.from({ length: colCount }, (_, i) => esc(t.headers[i] || `Col ${i + 1}`));
  const headerLine = `| ${headers.join(" | ")} |`;
  const dividerLine = `| ${headers.map(() => "---").join(" | ")} |`;
  const bodyLines = t.rows.map((r) => {
    const padded = Array.from({ length: colCount }, (_, i) => esc(r[i] || ""));
    return `| ${padded.join(" | ")} |`;
  });
  return [t.caption ? `**${esc(t.caption)}**` : "", headerLine, dividerLine, ...bodyLines]
    .filter(Boolean)
    .join("\n");
}

/**
 * Embeds a question's matchTable / tableData inside its text as Markdown pipe
 * table only if the row contents aren't already present in text (idempotent).
 */
export function embedStructuredTablesInText(question: unknown, baseText?: string): string {
  const rec = isRecord(question) ? question : null;
  const text = String(baseText ?? rec?.text ?? rec?.question ?? "").trim();
  if (!rec) return text;

  const mt = resolveMatchTable(rec);
  if (mt && mt.rows.length > 0) {
    const firstLeft = mt.rows[0]?.left?.replace(/^(?:\(?[a-dA-D1-4iIvV]+\)?[.)\-–:]\s*)/, "").trim();
    const firstRight = mt.rows[0]?.right?.replace(/^(?:\(?[a-dA-D1-4iIvV]+\)?[.)\-–:]\s*)/, "").trim();
    const alreadyInText =
      (firstLeft && firstLeft.length >= 2 && text.includes(firstLeft)) &&
      (firstRight && firstRight.length >= 2 && text.includes(firstRight));
    if (!alreadyInText) {
      const md = serializeMatchTableToMarkdown(mt);
      return insertTableBeforeCodeTrailer(text, md);
    }
    return text;
  }

  const rawTable = rec.table ?? rec.tableData ?? rec.table_data;
  const normT = normalizeGenericTable(rawTable);
  if (normT && normT.rows.length > 0) {
    const firstCell = normT.rows[0]?.[0]?.trim();
    const alreadyInText = firstCell && firstCell.length >= 2 && text.includes(firstCell) && text.includes("|");
    if (!alreadyInText) {
      const md = serializeTableToMarkdown(normT);
      if (md) return insertTableBeforeCodeTrailer(text, md);
    }
  }

  return text;
}

function insertTableBeforeCodeTrailer(text: string, tableMarkdown: string): string {
  if (!text) return tableMarkdown;
  const codeIdx = text.search(/(?:^|\n)\s*(?:(?:सही\s*)?(?:कूट|कोड|Codes?)\s*[:：\-–]?)/i);
  if (codeIdx > 0) {
    const before = text.slice(0, codeIdx).trimEnd();
    const after = text.slice(codeIdx).trimStart();
    return `${before}\n\n${tableMarkdown}\n\n${after}`;
  }
  return `${text}\n\n${tableMarkdown}`;
}

/**
 * Returns true if a question appears to be a Match-the-Following prompt whose
 * List-I / List-II items are completely missing (cut off / truncated).
 */
export function isTruncatedMatchQuestion(question: unknown): boolean {
  if (!isRecord(question)) return false;
  const text = String(question.text ?? question.question ?? "").trim();
  if (!text) return false;

  const looksLikeMatchPrompt =
    MATCH_BOTH_LISTS_RE.test(text) ||
    (/सुमेलित\s*(?:कीजि(?:ये|ए)|करें)/i.test(text) && CODE_HEADER_RE.test(text)) ||
    (/सूची\s*[-–—]?\s*(?:I|1)\b/i.test(text) && /सूची\s*[-–—]?\s*(?:II|2)\b/i.test(text));

  if (!looksLikeMatchPrompt) return false;

  // 1. Structured matchTable / matchData / pairData / 2-col table present?
  if (resolveMatchTable(question)) return false;

  // 2. Generic table with rows present?
  const rawTable = question.table ?? question.tableData ?? question.table_data;
  const normT = normalizeGenericTable(rawTable);
  if (normT && normT.rows.length >= 2) return false;

  // 3. Inline Markdown pipe table with >= 2 content rows present in text?
  const pipeLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes("|") && !/^\|?[\s\-:|]+\|?$/.test(l));
  if (pipeLines.length >= 2) return false;

  // 4. Inline labeled list items present inside text (e.g. A. ... B. ... and (i) ... (ii) ...)?
  if (HAS_INLINE_LIST_ITEMS_RE.test(text)) return false;

  // 5. Inline arrows (A. foo -> 1. bar) >= 2 valid left->right data pairs (ignoring header & dangling arrows)?
  const arrowJoined = text.replace(/(->|→|=>)\s*\n+\s*/g, "$1 ");
  const validArrowPairs = arrowJoined
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => {
      const m = l.match(/\s*(?:->|→|=>)\s*/);
      if (!m || m.index === undefined) return false;
      const left = l.slice(0, m.index).trim();
      const right = l.slice(m.index + m[0].length).trim();
      if (!left || !right) return false;
      if (/(?:->|→|=>)\s*$/.test(right)) return false;
      if (/(?:सूची|स्तम्भ|स्तंभ|List|Column)/i.test(left) && /(?:सूची|स्तम्भ|स्तंभ|List|Column)/i.test(right) && !/^[A-Da-d1-4][.)]/.test(left)) return false;
      // If a wrapped next line itself was another item marker of the same left list (e.g. "A. ... -> B. ..."), not a pair!
      if (/^[A-Da-d][.)]\s/.test(left) && /^[B-Eb-e][.)]\s/.test(right)) return false;
      return true;
    });
  if (validArrowPairs.length >= 2) return false;

  // 6. Non-table match questions like "निम्न में से कौन सा सुमेलित नहीं है?" where options are pairs
  if (/सुमेलित\s+नहीं\s+है|सही\s+सुमेलित\s+(?:युग्म|नहीं)|असत्य\s+युग्म|गलत\s+युग्म/i.test(text) && !MATCH_BOTH_LISTS_RE.test(text) && !CODE_HEADER_RE.test(text)) {
    return false;
  }

  return true;
}

/**
 * Returns true if a table already promoted to matchTable shouldn't also render as QuestionTable.
 */
export function isTableSameAsMatchTable(rawTable: unknown, mt: ResolvedMatchTable | null): boolean {
  if (!rawTable || !mt) return false;
  const norm = normalizeGenericTable(rawTable);
  if (!norm || norm.rows.length !== mt.rows.length) return false;
  const colCount = Math.max(norm.headers.length, ...norm.rows.map((r) => r.length));
  if (colCount !== 2) return false;
  return norm.rows.every(
    (r, idx) =>
      String(r[0] ?? "").trim() === mt.rows[idx].left.trim() &&
      String(r[1] ?? "").trim() === mt.rows[idx].right.trim()
  );
}
