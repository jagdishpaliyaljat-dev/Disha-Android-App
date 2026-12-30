import { ExamHistoryEntry, QuestionClassification } from "./schema";

const DEVANAGARI_DIGITS: Record<string, string> = {
  "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
  "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
};

export function toAsciiYear(str: string | number | undefined | null): string {
  if (str === undefined || str === null) return "";
  const s = String(str).replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d);
  const match = s.match(/\b(19\d{2}|20\d{2})\b/);
  return match ? match[1] : s.trim();
}

export function cleanExamName(name: string): string {
  if (!name) return "";
  return name
    .replace(/^(?:EXAM|EXAMINATION|PAPER|परीक्षा|प्रतियोगी\s*परीक्षा)\s*[:.\-–]?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ExamDetectionResult {
  examHistory: ExamHistoryEntry[];
  questionClassification: QuestionClassification;
  isPYQ: boolean;
  cleanText: string;
  cleanExplanation?: string;
}

/**
 * Normalizes an array of raw exam entries, deduplicating them by (normalized examName + year).
 */
export function normalizeExamHistory(rawList: any[]): ExamHistoryEntry[] {
  if (!Array.isArray(rawList) || rawList.length === 0) return [];

  const seen = new Set<string>();
  const normalized: ExamHistoryEntry[] = [];

  for (const item of rawList) {
    if (!item) continue;
    let examName = "";
    let year: string | number | undefined;
    let verified = true;
    let shift: string | undefined;

    if (typeof item === "string") {
      const parsed = parseSingleExamString(item);
      if (parsed) {
        examName = parsed.examName;
        year = parsed.year;
        verified = parsed.verified ?? true;
        shift = parsed.shift;
      } else {
        examName = cleanExamName(item);
      }
    } else if (typeof item === "object") {
      examName = cleanExamName(
        String(item.examName || item.exam || item.name || item.title || item.examination || "")
      );
      const rawYear = item.year ?? item.examYear ?? item.paperYear;
      if (rawYear !== undefined && rawYear !== null && String(rawYear).trim() !== "") {
        const ascii = toAsciiYear(rawYear);
        year = /^\d{4}$/.test(ascii) ? parseInt(ascii, 10) : ascii;
      }
      if (item.verified !== undefined) {
        verified = Boolean(item.verified);
      }
      if (item.shift) shift = String(item.shift).trim();
    }

    if (!examName) continue;

    const dedupKey = `${examName.toLowerCase().replace(/\s+/g, "")}__${year || ""}`;
    if (!seen.has(dedupKey)) {
      seen.add(dedupKey);
      normalized.push({
        examName,
        ...(year ? { year } : {}),
        verified,
        ...(shift ? { shift } : {}),
      });
    }
  }

  return normalized;
}

/**
 * Parses a string like "CET 12th Level – 2023" or "Patwari 2021 (Shift 1)"
 */
export function parseSingleExamString(str: string): ExamHistoryEntry | null {
  const trimmed = str.trim();
  if (!trimmed) return null;

  // Pattern: "Exam Name [–-:] Year (Shift)"
  const ascii = trimmed.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d);
  const match = ascii.match(/^(.+?)(?:[\s,–\-:]+)(\b(?:19\d{2}|20\d{2})\b)(?:\s*(?:\(([^)]+)\)|shift\s*(\d+)))?$/i);
  if (match) {
    const rawName = cleanExamName(match[1]);
    const yr = parseInt(match[2], 10);
    const shift = match[3] || match[4];
    if (rawName) {
      return {
        examName: rawName,
        year: yr,
        verified: true,
        ...(shift ? { shift: shift.trim() } : {}),
      };
    }
  }

  // Bracket format: "[CET 12th Level 2023]"
  const bracketMatch = ascii.match(/^\[([^\]]+)\]$/);
  if (bracketMatch) {
    return parseSingleExamString(bracketMatch[1]);
  }

  const cleaned = cleanExamName(trimmed);
  return cleaned ? { examName: cleaned, verified: true } : null;
}

/**
 * Extracts multiple Exam & Year pairs from raw text lines.
 * Examples supported:
 *
 * Exam: CET 12th Level
 * Year: 2023
 * Exam: Patwari
 * Year: 2021
 *
 * or
 *
 * [CET 12th Level – 2023]
 * [SSC CGL 2022]
 *
 * or
 *
 * परीक्षा: ग्राम विकास अधिकारी (VDO) 2021
 */
/**
 * Splits a string by comma/semicolon/pipe delimiters only at parenthesis/bracket depth 0,
 * so nested parenthetical tags like "CET (Graduation) 2023" stay intact.
 */
function splitTopLevelExamSegments(input: string): string[] {
  const segments: string[] = [];
  let current = "";
  let parenDepth = 0;
  let bracketDepth = 0;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "(") parenDepth++;
    else if (ch === ")" && parenDepth > 0) parenDepth--;
    else if (ch === "[") bracketDepth++;
    else if (ch === "]" && bracketDepth > 0) bracketDepth--;

    if (parenDepth === 0 && bracketDepth === 0 && (ch === "," || ch === ";" || ch === "|")) {
      if (current.trim()) segments.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) segments.push(current.trim());
  return segments;
}

/**
 * Parses a bracketed or inline multi-exam string such as:
 * "RAS Pre 2018, Patwar 2021, CET (Graduation) 2023, RSMSSB JE 2024"
 * Returns [] if the content does not look like genuine exam+year provenance.
 */
export function parseExamBracketContent(content: string): ExamHistoryEntry[] {
  const trimmed = (content || "").trim();
  if (!trimmed) return [];

  const asciiAll = trimmed.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d);
  const hasExplicitExamPrefix = /^(?:EXAM|EXAMINATION|PAPER|परीक्षा|प्रतियोगी\s*परीक्षा)\s*[:.\-–]/i.test(trimmed);
  const hasFourDigitYear = /\b(?:19\d{2}|20\d{2})\b/.test(asciiAll);

  // Guard against normal parenthetical text inside questions (e.g. "(अ) ... (ब) ...", "(x + y)", "(only I)")
  if (!hasFourDigitYear && !hasExplicitExamPrefix) {
    return [];
  }
  if (/^[A-Ea-e1-5क-ङ][.)]/.test(trimmed)) {
    return [];
  }

  const segments = splitTopLevelExamSegments(trimmed);
  const parsedEntries: ExamHistoryEntry[] = [];

  for (const seg of segments) {
    const segAscii = seg.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d);
    // Skip pure-number/option-like fragments
    if (/^[A-Ea-e1-5क-ङ][.)]?$/.test(seg)) continue;
    if (/^(?:19\d{2}|20\d{2})$/.test(segAscii) && parsedEntries.length > 0 && !parsedEntries[parsedEntries.length - 1].year) {
      parsedEntries[parsedEntries.length - 1].year = parseInt(segAscii, 10);
      continue;
    }
    const parsed = parseSingleExamString(seg);
    if (parsed && parsed.examName && (parsed.year || hasExplicitExamPrefix)) {
      parsedEntries.push(parsed);
    }
  }

  return normalizeExamHistory(parsedEntries);
}

/**
 * Extracts a balanced trailing (...) or [...] group at the end of a line,
 * supporting nested parentheses such as "Question? (RAS Pre 2018, CET (Graduation) 2023)".
 */
function extractTrailingBalancedBracket(line: string): {
  prefix: string;
  inner: string;
} | null {
  const trimmedRight = line.trimEnd();
  if (!trimmedRight) return null;
  const closeChar = trimmedRight[trimmedRight.length - 1];
  if (closeChar !== ")" && closeChar !== "]") return null;
  const openChar = closeChar === ")" ? "(" : "[";

  let depth = 0;
  for (let i = trimmedRight.length - 1; i >= 0; i--) {
    const ch = trimmedRight[i];
    if (ch === closeChar) depth++;
    else if (ch === openChar) {
      depth--;
      if (depth === 0) {
        const inner = trimmedRight.slice(i + 1, trimmedRight.length - 1).trim();
        const prefix = trimmedRight.slice(0, i).trimEnd();
        return { prefix, inner };
      }
    }
  }
  return null;
}

export function extractExamsFromText(text: string): {
  exams: ExamHistoryEntry[];
  cleanText: string;
} {
  if (!text) return { exams: [], cleanText: "" };

  const lines = text.split("\n");
  const remainingLines: string[] = [];
  const extracted: ExamHistoryEntry[] = [];

  let pendingExamName: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Check for "Exam: ..." / "परीक्षा: ..."
    const examMatch = trimmed.match(/^(?:EXAM|EXAMINATION|PAPER|परीक्षा|प्रतियोगी\s*परीक्षा)\s*[:.\-–]\s*(.+)$/i);
    const yearMatch = trimmed.match(/^(?:YEAR|EXAM_YEAR|SESSION|वर्ष|सत्र)\s*[:.\-–]\s*(.+)$/i);

    if (examMatch) {
      if (pendingExamName) {
        // Previous exam didn't have a Year: line, store it now
        extracted.push({ examName: pendingExamName, verified: true });
      }
      const rawVal = examMatch[1].trim();
      const multiParsed = parseExamBracketContent(rawVal);
      if (multiParsed.length > 0) {
        extracted.push(...multiParsed);
        pendingExamName = null;
      } else {
        const inlineParsed = parseSingleExamString(rawVal);
        if (inlineParsed && inlineParsed.year) {
          extracted.push(inlineParsed);
          pendingExamName = null;
        } else {
          pendingExamName = cleanExamName(rawVal);
        }
      }
      continue; // Skip line from remaining text
    }

    if (yearMatch && pendingExamName) {
      const yrStr = toAsciiYear(yearMatch[1]);
      const yrNum = /^\d{4}$/.test(yrStr) ? parseInt(yrStr, 10) : yrStr;
      extracted.push({
        examName: pendingExamName,
        year: yrNum,
        verified: true,
      });
      pendingExamName = null;
      continue; // Skip line from remaining text
    }

    // Standalone or trailing balanced bracketed exam(s), e.g.:
    // "(RAS Pre 2018, Patwar 2021, CET (Graduation) 2023)", "Question? [RAS Pre 2021]", or "[REET 2022] (L2)"
    const trailing = extractTrailingBalancedBracket(line);
    if (trailing && !/^[A-Ea-e1-5क-ङ][.)]/.test(trimmed)) {
      const parsedList = parseExamBracketContent(trailing.inner);
      if (parsedList.length > 0) {
        extracted.push(...parsedList);
        if (trailing.prefix.trim()) {
          remainingLines.push(trailing.prefix);
        }
        continue;
      }
      // Handle trailing shift/level tag like "(L2)" or "(Shift 1)" following a bracketed exam tag like "[REET 2022]"
      if (/^(?:L[12]|Level\s*[-–]?\s*[12]|Shift\s*[-–]?\s*[1-4I]+|Paper\s*[-–]?\s*[1-4I]+|Stage\s*[-–]?\s*[1-2I]+|Pre|Mains)$/i.test(trailing.inner.trim())) {
        const prevTrailing = extractTrailingBalancedBracket(trailing.prefix);
        if (prevTrailing) {
          const prevParsed = parseExamBracketContent(prevTrailing.inner);
          if (prevParsed.length > 0) {
            const shiftLabel = trailing.inner.trim();
            extracted.push(
              ...prevParsed.map((entry, idx) =>
                idx === prevParsed.length - 1 && !entry.shift ? { ...entry, shift: shiftLabel } : entry
              )
            );
            if (prevTrailing.prefix.trim()) {
              remainingLines.push(prevTrailing.prefix);
            }
            continue;
          }
        }
      }
    }

    remainingLines.push(line);
  }

  // If there was a trailing pending exam without year
  if (pendingExamName) {
    extracted.push({ examName: pendingExamName, verified: true });
  }

  return {
    exams: normalizeExamHistory(extracted),
    cleanText: remainingLines.join("\n").trim(),
  };
}

/**
 * Universal Exam Detector for an MCQ object.
 * Inspects all possible locations:
 * 1. raw.examHistory (array)
 * 2. raw.exam / raw.year
 * 3. Text lines in question stem or explanation
 * 4. Parent / section level batch metadata
 */
export function detectQuestionExams(
  raw: any,
  _sectionMeta?: { exam?: string; year?: string | number }
): ExamDetectionResult {
  const combinedEntries: ExamHistoryEntry[] = [];

  // 1. Direct examHistory array
  if (Array.isArray(raw?.examHistory)) {
    combinedEntries.push(...normalizeExamHistory(raw.examHistory));
  }
  if (Array.isArray(raw?.exams)) {
    combinedEntries.push(...normalizeExamHistory(raw.exams));
  }
  if (Array.isArray(raw?.exam_history)) {
    combinedEntries.push(...normalizeExamHistory(raw.exam_history));
  }

  // 2. Legacy single fields on the question
  const directExam = raw?.exam || raw?.examName || raw?.exam_name || raw?.examination;
  const directYear = raw?.year || raw?.examYear || raw?.exam_year || raw?.paperYear;
  if (directExam && typeof directExam === "string" && directExam.trim()) {
    const yrStr = directYear !== undefined ? toAsciiYear(directYear) : undefined;
    const yrNum = yrStr && /^\d{4}$/.test(yrStr) ? parseInt(yrStr, 10) : yrStr;
    combinedEntries.push({
      examName: cleanExamName(directExam),
      ...(yrNum ? { year: yrNum } : {}),
      verified: true,
    });
  }

  // 3. Extract any embedded Exam: / Year: lines or bracketed tags from question text
  const textToScan =
    typeof raw?.question === "string"
      ? raw.question
      : typeof raw?.text === "string"
      ? raw.text
      : typeof raw?.questionText === "string"
      ? raw.questionText
      : "";
  const { exams: textExams, cleanText } = extractExamsFromText(textToScan);
  if (textExams.length > 0) {
    combinedEntries.push(...textExams);
  }

  // Check explanation for trailing Exam / Year blocks
  let cleanExplanation = typeof raw?.explanation === "string" ? raw.explanation : "";
  if (cleanExplanation) {
    const { exams: expExams, cleanText: expCleaned } = extractExamsFromText(cleanExplanation);
    if (expExams.length > 0) {
      combinedEntries.push(...expExams);
      cleanExplanation = expCleaned;
    }
  }

  // 4. STRICT RULE: Never fallback to section/batch/global metadata or automatically assign exam/year.
  // Question-level metadata must be completely independent for each question.

  const finalHistory = normalizeExamHistory(combinedEntries);
  const isPYQ = finalHistory.some((e) => e.verified !== false) || Boolean(raw?.isPYQ);

  let questionClassification: QuestionClassification = "practice";
  if (raw?.questionClassification) {
    questionClassification = raw.questionClassification;
  } else if (isPYQ) {
    questionClassification = "pyq";
  }

  return {
    examHistory: finalHistory,
    questionClassification,
    isPYQ,
    cleanText: cleanText || textToScan,
    ...(typeof raw?.explanation === "string" ? { cleanExplanation } : {}),
  };
}

/**
 * Merges two exam history arrays without duplicating any exams, preserving all verified entries.
 */
export function mergeExamHistories(
  existing: ExamHistoryEntry[] = [],
  incoming: ExamHistoryEntry[] = []
): ExamHistoryEntry[] {
  return normalizeExamHistory([...existing, ...incoming]);
}
