import { Question } from "../types";
import { detectQuestionExams } from "../lib/mcqImport/examDetector";

export const YEAR_FILTER_ALL = "all";
export const YEAR_FILTER_NONE = "__no_year__";

const DEVANAGARI_DIGITS: Record<string, string> = {
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9",
};

function extractFourDigitYears(raw: unknown): string[] {
  if (raw === undefined || raw === null) return [];
  const ascii = String(raw).replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d);
  const matches = ascii.match(/\b(?:19\d{2}|20\d{2})\b/g);
  return matches ? Array.from(new Set(matches)) : [];
}

/**
 * Returns sorted unique 4-digit years (newest first) for a question.
 * Checks explicit metadata first (year, examYear, examHistory), then falls back
 * to detectQuestionExams(q) when no explicit year is present.
 */
export function extractQuestionYears(q: Question): string[] {
  const years = new Set<string>();

  for (const yr of extractFourDigitYears(q.year)) years.add(yr);
  for (const yr of extractFourDigitYears(q.examYear)) years.add(yr);

  if (Array.isArray(q.examHistory)) {
    for (const entry of q.examHistory) {
      for (const yr of extractFourDigitYears(entry?.year)) years.add(yr);
    }
  }

  if (years.size === 0) {
    const detected = detectQuestionExams(q);
    for (const entry of detected.examHistory) {
      for (const yr of extractFourDigitYears(entry?.year)) years.add(yr);
    }
  }

  return Array.from(years).sort((a, b) => Number(b) - Number(a));
}

export function buildQuestionYearsMap(questions: Question[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const q of questions) {
    map.set(q.id, extractQuestionYears(q));
  }
  return map;
}

export function getQuestionYearCounts(
  questions: Question[],
  yearsMap: Map<string, string[]>
): { years: { year: string; count: number }[]; noYearCount: number } {
  const counts = new Map<string, number>();
  let noYearCount = 0;

  for (const q of questions) {
    const yrs = yearsMap.get(q.id) ?? extractQuestionYears(q);
    if (yrs.length === 0) {
      noYearCount++;
      continue;
    }
    for (const yr of yrs) {
      counts.set(yr, (counts.get(yr) || 0) + 1);
    }
  }

  const years = Array.from(counts.entries())
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => Number(b.year) - Number(a.year));

  return { years, noYearCount };
}

export function matchesYearFilter(
  q: Question,
  yearFilter: string,
  yearsMap?: Map<string, string[]>
): boolean {
  if (!yearFilter || yearFilter === YEAR_FILTER_ALL) return true;
  const yrs = yearsMap?.get(q.id) ?? extractQuestionYears(q);
  if (yearFilter === YEAR_FILTER_NONE) return yrs.length === 0;
  return yrs.includes(yearFilter);
}

export function formatQuestionYearBadge(years?: string[]): string | null {
  if (!years || years.length === 0) return null;
  if (years.length === 1) return years[0];
  return `${years[0]} +${years.length - 1}`;
}
