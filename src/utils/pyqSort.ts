import { PYQPaper } from "../types";

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

/** Extracts (month, day, shift) from paper titles like "CET 12 LEVEL [01 DEC 1ST SHIFT ]". */
function extractTitleDateShiftKey(title: string): number | null {
  const s = (title || "").toLowerCase();
  const dateMatch = s.match(/\b(\d{1,2})\s*(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/);
  if (!dateMatch) return null;
  const day = parseInt(dateMatch[1], 10);
  const month = MONTH_MAP[dateMatch[2]] || 0;
  const shiftMatch = s.match(/\b(1st|2nd|3rd|4th|shift\s*1|shift\s*2|shift\s*3|i{1,3})\b/);
  let shift = 0;
  if (shiftMatch) {
    const tok = shiftMatch[1];
    if (tok === "1st" || tok === "shift 1" || tok === "i") shift = 1;
    else if (tok === "2nd" || tok === "shift 2" || tok === "ii") shift = 2;
    else if (tok === "3rd" || tok === "shift 3" || tok === "iii") shift = 3;
    else if (tok === "4th") shift = 4;
  }
  return month * 1000 + day * 10 + shift;
}

/**
 * Sorts PYQ papers deterministically:
 * 1. Explicit positive `sortOrder` ascending (1, 2, 3...)
 * 2. `paperYear` descending
 * 3. `examDate` ascending (when present)
 * 4. Parsed date + shift from title (e.g. 01 Dec 1st -> 01 Dec 2nd -> 02 Dec 1st)
 * 5. Natural numeric title order
 */
export function sortPYQPapers(papers: PYQPaper[]): PYQPaper[] {
  return [...papers].sort((a, b) => {
    const aOrder = typeof a.sortOrder === "number" && a.sortOrder > 0 ? a.sortOrder : Number.MAX_SAFE_INTEGER;
    const bOrder = typeof b.sortOrder === "number" && b.sortOrder > 0 ? b.sortOrder : Number.MAX_SAFE_INTEGER;
    if (aOrder !== bOrder) return aOrder - bOrder;

    const aYear = parseInt(a.paperYear || "0", 10) || 0;
    const bYear = parseInt(b.paperYear || "0", 10) || 0;
    if (aYear !== bYear) return bYear - aYear;

    if (a.examDate && b.examDate && a.examDate !== b.examDate) {
      return a.examDate.localeCompare(b.examDate);
    }

    const aKey = extractTitleDateShiftKey(a.title || "");
    const bKey = extractTitleDateShiftKey(b.title || "");
    if (aKey !== null && bKey !== null && aKey !== bKey) {
      return aKey - bKey;
    }

    return (a.title || "").localeCompare(b.title || "", undefined, { numeric: true, sensitivity: "base" });
  });
}

/** Normalizes messy spacing inside brackets/dates for clean card display. */
export function formatCleanPYQTitle(title: string): string {
  return (title || "")
    .replace(/\s+/g, " ")
    .replace(/\[\s+/g, "[")
    .replace(/\s+\]/g, "]")
    .replace(/\b(\d{1,2})(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)\b/gi, "$1 $2")
    .trim();
}
