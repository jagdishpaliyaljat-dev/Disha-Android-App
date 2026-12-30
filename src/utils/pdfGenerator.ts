import { Chapter, Question, ProgressStore, Subject, PYQPaper, LiveTest } from "../types";
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import { formatMathAndChemistryLatex } from "./questionsParser";
import {
  getSubjectDisplayName,
  getChapterDisplayName,
  getTopicDisplayName,
} from "./curriculumUtils";

export type PDFFormatCard = "question_paper" | "question_paper_omr" | "answer_key" | "detailed_solutions" | "json";

export function downloadJSON(questions: any[], filename: string) {
  const json = JSON.stringify(questions, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export type ContentSourceType =
  | "subject"
  | "chapter"
  | "topic"
  | "practice_test"
  | "mock_test"
  | "live_test"
  | "pyq"
  | "wrong_practice"
  | "wrong_review"
  | "bookmarked"
  | "question_bank"
  | "test_series";

export interface PDFExportOptions {
  contentType?: ContentSourceType;
  subjectId?: string | "all";
  chapterId?: string | "all";
  topicId?: string | "all";
  testId?: string;
  pyqId?: string;
  filterType: "all" | "wrong" | "bookmarked";
  format: PDFFormatCard;
  layout: "single" | "compact";
  fontSize: "normal" | "large";
  colorMode?: "color" | "bw";
  questionLimit?: number | "all";
  customRangeStart?: number;
  customRangeEnd?: number;
  shuffle?: boolean;
  
  // Document Toggles
  includeCoverPage: boolean;
  showPageNumbers: boolean;
  showHeaderFooter: boolean;
  includeTestInstructions: boolean;
  includeSubjectTopicNames: boolean;
  includeBlankAnswerSheet: boolean;

  // Metadata & Customization
  customTitle?: string;
  testName?: string;
  examName?: string;
  studentName?: string;
  rollNumber?: string;
  maxMarks?: number;
  durationMinutes?: number;
  instructionsText?: string;
}

export interface FilteredQuestionsResult {
  questions: Question[];
  subjectTitle: string;
  chapterTitle?: string;
  topicTitle?: string;
  testTitle?: string;
  examName?: string;
  examYear?: string;
  count: number;
  totalCandidateCount: number;
  maxMarks?: number;
  durationMinutes?: number;
  instructionsText?: string;
}

function normalizeCurriculumId(value?: string | null): string {
  return String(value || "").toLowerCase().replace(/[-_]/g, "").trim();
}

/**
 * Filter and prepare questions based on user selection criteria
 */
export function filterQuestionsForExport(
  allSubjects: Subject[],
  allChapters: Chapter[],
  progressStore: ProgressStore,
  options: PDFExportOptions,
  pyqPapers?: PYQPaper[],
  liveTests?: LiveTest[]
): FilteredQuestionsResult {
  let selectedSubjectTitle = "General Studies";
  let selectedChapterTitle: string | undefined = undefined;
  let selectedTopicTitle: string | undefined = undefined;
  let selectedTestTitle: string | undefined = options.testName || undefined;
  let selectedExamName: string | undefined = options.examName || undefined;
  let selectedExamYear: string | undefined = undefined;
  let maxMarks: number | undefined = options.maxMarks;
  let durationMinutes: number | undefined = options.durationMinutes;
  let instructionsText: string | undefined = options.instructionsText;

  const safeSubjects = Array.isArray(allSubjects) ? allSubjects : [];
  const safeChapters = Array.isArray(allChapters) ? allChapters : [];
  const safeProgress = progressStore || {};

  let candidateQuestions: { q: Question; chapterName?: string; topicName?: string }[] = [];

  // 1. Handle PYQs
  if (options.contentType === "pyq" && options.pyqId && pyqPapers) {
    const paper = pyqPapers.find((p) => p.id === options.pyqId);
    if (paper) {
      selectedTestTitle = paper.hindiTitle || paper.title;
      selectedExamName = paper.examBoard || paper.category || "Official PYQ Exam";
      selectedExamYear = paper.paperYear;
      maxMarks = paper.totalMarks;
      durationMinutes = paper.durationMinutes;
      instructionsText = paper.hindiDescription || paper.description;
      selectedSubjectTitle = paper.category || "Previous Year Paper";

      for (const q of Array.isArray(paper.questions) ? paper.questions : []) {
        if (q) candidateQuestions.push({ q });
      }
    }
  }
  // 2. Handle Live / Mock Tests
  else if ((options.contentType === "live_test" || options.contentType === "mock_test" || options.contentType === "practice_test") && options.testId && liveTests) {
    const test = liveTests.find((t) => t.id === options.testId);
    if (test) {
      selectedTestTitle = test.hindiTitle || test.title;
      selectedExamName = test.examCategory || "Practice Test Series";
      maxMarks = test.totalMarks;
      durationMinutes = test.durationMinutes;
      instructionsText = test.instructions;
      selectedSubjectTitle = test.examCategory || "Live Test";

      for (const q of Array.isArray(test.questions) ? test.questions : []) {
        if (q) candidateQuestions.push({ q });
      }
    }
  }
  // 3. Subject / Chapter / Topic / Question Bank filtering
  else {
    let filteredChapters = safeChapters;
    if (options.subjectId && options.subjectId !== "all") {
      const targetNorm = normalizeCurriculumId(options.subjectId);
      const subj = safeSubjects.find(
        (s) =>
          s &&
          (normalizeCurriculumId(s.id) === targetNorm ||
            (s.slug && normalizeCurriculumId(s.slug) === targetNorm))
      );
      if (subj) {
        selectedSubjectTitle = getSubjectDisplayName(subj);
      }
      const slugNorm = subj?.slug ? normalizeCurriculumId(subj.slug) : "";
      const subjIdNorm = subj?.id ? normalizeCurriculumId(subj.id) : targetNorm;
      filteredChapters = safeChapters.filter((c) => {
        if (!c) return false;
        if (!c.subjectId) return true;
        const cSubNorm = normalizeCurriculumId(c.subjectId);
        return (
          cSubNorm === targetNorm ||
          cSubNorm === subjIdNorm ||
          Boolean(slugNorm && cSubNorm === slugNorm)
        );
      });
    }

    if (options.chapterId && options.chapterId !== "all") {
      const ch = safeChapters.find((c) => c && c.id === options.chapterId);
      if (ch) {
        selectedChapterTitle = `Chapter ${ch.number}: ${getChapterDisplayName(ch)}`;
      }
      filteredChapters = filteredChapters.filter((c) => c && c.id === options.chapterId);
    }

    for (const ch of filteredChapters) {
      const topics = Array.isArray(ch?.topics) ? ch.topics : [];
      for (const top of topics) {
        if (!top) continue;
        if (options.topicId && options.topicId !== "all" && top.id !== options.topicId) {
          continue;
        }
        if (options.topicId && options.topicId !== "all" && top.id === options.topicId) {
          selectedTopicTitle = getTopicDisplayName(top);
        }

        const questions = Array.isArray(top.questions) ? top.questions : [];
        for (const q of questions) {
          if (!q) continue;
          candidateQuestions.push({
            q,
            chapterName: getChapterDisplayName(ch),
            topicName: getTopicDisplayName(top),
          });
        }
      }
    }
  }

  // De-duplicate questions preserving order
  const seenIds = new Set<string>();
  let uniqueQuestions: Question[] = [];

  for (const item of candidateQuestions) {
    if (!item?.q?.id || seenIds.has(item.q.id)) continue;
    seenIds.add(item.q.id);

    // Filter type (wrong / bookmarked)
    const p = safeProgress[item.q.id];
    if (options.filterType === "wrong" || options.contentType === "wrong_practice" || options.contentType === "wrong_review") {
      if (p?.status !== "wrong") continue;
    } else if (options.filterType === "bookmarked" || options.contentType === "bookmarked") {
      if (!p?.bookmarked) continue;
    }

    const enrichedQ: Question = (item.chapterName || item.topicName)
      ? ({
          ...item.q,
          ...(item.chapterName && !(item.q as any).chapterTitle ? { chapterTitle: item.chapterName } : {}),
          ...(item.topicName && !(item.q as any).topicTitle ? { topicTitle: item.topicName } : {}),
        } as Question)
      : item.q;
    uniqueQuestions.push(enrichedQ);
  }

  const totalCandidateCount = uniqueQuestions.length;

  // Custom range
  if (options.customRangeStart && options.customRangeEnd && options.customRangeStart > 0 && options.customRangeEnd >= options.customRangeStart) {
    const startIdx = options.customRangeStart - 1;
    const endIdx = options.customRangeEnd;
    uniqueQuestions = uniqueQuestions.slice(startIdx, endIdx);
  }
  // Standard batch limit
  else if (
    options.questionLimit &&
    options.questionLimit !== "all" &&
    Number(options.questionLimit) > 0 &&
    Number(options.questionLimit) < uniqueQuestions.length
  ) {
    uniqueQuestions = uniqueQuestions.slice(0, Number(options.questionLimit));
  }

  // Shuffle if required
  if (options.shuffle && uniqueQuestions.length > 1) {
    uniqueQuestions = [...uniqueQuestions];
    for (let i = uniqueQuestions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [uniqueQuestions[i], uniqueQuestions[j]] = [uniqueQuestions[j], uniqueQuestions[i]];
    }
  }

  return {
    questions: uniqueQuestions,
    subjectTitle: selectedSubjectTitle,
    chapterTitle: selectedChapterTitle,
    topicTitle: selectedTopicTitle,
    testTitle: selectedTestTitle,
    examName: selectedExamName,
    examYear: selectedExamYear,
    count: uniqueQuestions.length,
    totalCandidateCount,
    maxMarks: maxMarks || Math.round(uniqueQuestions.length * 2),
    durationMinutes: durationMinutes || Math.max(15, Math.ceil(uniqueQuestions.length * 1.2)),
    instructionsText,
  };
}

/**
 * Renders parsed question content for printable HTML.
 */
export interface ParsedQuestionComponents {
  intro: string;
  examBadge?: string;
  assertion?: { label: string; body: string };
  reason?: { label: string; body: string };
  statements: { label: string; body: string }[];
  matchPairs: { left: string; right: string }[];
  leftTitle: string;
  rightTitle: string;
  instruction?: string;
  sequenceItems: string[];
  tableData?: { headers: string[]; rows: string[][] };
  imageUrl?: string;
}

export function parseExamQuestion(rawText: string, question?: Question): ParsedQuestionComponents {
  let intro = formatMathAndChemistryLatex(rawText || (question as any)?.question || "");
  let examBadge: string | undefined = undefined;
  let assertion: { label: string; body: string } | undefined = undefined;
  let reason: { label: string; body: string } | undefined = undefined;
  let statements: { label: string; body: string }[] = [];
  let matchPairs: { left: string; right: string }[] = [];
  let leftTitle = "सूची-I";
  let rightTitle = "सूची-II";
  let instruction: string | undefined = undefined;
  let sequenceItems: string[] = [];
  let tableData: { headers: string[]; rows: string[][] } | undefined = undefined;
  let imageUrl: string | undefined = question?.imageUrl || (question as any)?.image?.url || (question as any)?.image?.dataUrl;

  // 1. Extract exam reference from metadata or text
  if (question) {
    if (question.exam || question.year) {
      examBadge = [question.exam, question.year].filter(Boolean).join(" ");
    } else if (Array.isArray(question.examHistory) && question.examHistory.length > 0) {
      const first = question.examHistory[0];
      examBadge = [first.examName, first.year].filter(Boolean).join(" ");
    } else if (question.examName || question.examYear) {
      examBadge = [question.examName, question.examYear].filter(Boolean).join(" ");
    }
  }

  // Check inline exam badge if none in metadata (e.g. [RAS Pre 2021] or (RPSC 2nd Grade 2022))
  if (!examBadge) {
    const inlineBadgeMatch = intro.match(/(?:\[|\()([A-Z0-9\s\.\-–\/]+(?:Pre|Mains|Grade|Exam|Paper|REET|RAS|RPSC|CET|SI|Police|LDC|Patwar|Teacher)[\s\S]*?)(?:\]|\))/i);
    if (inlineBadgeMatch) {
      examBadge = inlineBadgeMatch[1].trim();
      intro = intro.replace(inlineBadgeMatch[0], "").trim();
    }
  }

  // 2. Structured properties from Question object
  if (question) {
    const q = question as any;
    if (Array.isArray(q.statements) && q.statements.length > 0) {
      statements = q.statements.map((s: any, idx: number) => {
        if (typeof s === "string") return { label: `(${idx + 1})`, body: s };
        return { label: s.label || `(${s.number || idx + 1})`, body: s.body || s.text || String(s) };
      });
    }
    if (q.assertion) {
      assertion = typeof q.assertion === "string"
        ? { label: "कथन (A)", body: q.assertion }
        : { label: q.assertion.label || "कथन (A)", body: q.assertion.body || String(q.assertion) };
    }
    if (q.reason) {
      reason = typeof q.reason === "string"
        ? { label: "कारण (R)", body: q.reason }
        : { label: q.reason.label || "कारण (R)", body: q.reason.body || String(q.reason) };
    }
    if (q.instruction) {
      instruction = q.instruction;
    }
    if (Array.isArray(q.sequenceItems) && q.sequenceItems.length > 0) {
      sequenceItems = q.sequenceItems.map((item: any) => (typeof item === "string" ? item : (item?.text || String(item))));
    }
    if (q.tableData && q.tableData.headers) {
      tableData = q.tableData;
    } else if (q.table && q.table.headers) {
      const safeRows = (q.table.rows || []).map((r: any) => (Array.isArray(r) ? r : (r.cells || [])));
      tableData = { headers: q.table.headers, rows: safeRows };
    }

    if (q.matchTable) {
      leftTitle = q.matchTable.leftTitle || "सूची-I";
      rightTitle = q.matchTable.rightTitle || "सूची-II";
      const pairs = q.matchTable.pairs || q.matchTable.rows || [];
      pairs.forEach((p: any) => {
        if (p) matchPairs.push({ left: p.left || p.col1 || "—", right: p.right || p.col2 || "—" });
      });
    } else if (q.matchData || (q.listI && q.listII)) {
      const list1 = q.matchData?.listI || q.listI || [];
      const list2 = q.matchData?.listII || q.listII || [];
      const maxL = Math.max(list1.length, list2.length);
      for (let k = 0; k < maxL; k++) {
        matchPairs.push({ left: list1[k] || "—", right: list2[k] || "—" });
      }
    } else if (Array.isArray(q.pairData) && q.pairData.length > 0) {
      q.pairData.forEach((p: any) => {
        if (p) matchPairs.push({ left: p.left || "—", right: p.right || "—" });
      });
    }
  }

  // 3. Fallback: Parse unparsed text if structured attributes are not set
  if (statements.length === 0 && !assertion && matchPairs.length === 0 && sequenceItems.length === 0 && !tableData) {
    // 3A. Assertion & Reason detection
    const arMatch = intro.match(
      /(?:^|\n|\s)(?:अभिकथन|कथन|Assertion)\s*\(?\s*A\s*\)?\s*[:\-–]\s*([\s\S]*?)(?:(?:\n|\s)(?:कारण|Reason)\s*\(?\s*R\s*\)?\s*[:\-–]\s*([\s\S]*))$/i
    );
    if (arMatch) {
      const introPart = intro.slice(0, arMatch.index).trim();
      const aText = arMatch[1].trim();
      const rRaw = arMatch[2].trim();

      const outroMatch = rRaw.match(/(?:\n|\s)(?:उपर्युक्त|उपरोक्त|नीचे\s+दिए|सही\s+कूट|कूट|Which\s+of|Select)[\s\S]*$/i);
      let rText = rRaw;
      if (outroMatch && outroMatch.index) {
        rText = rRaw.slice(0, outroMatch.index).trim();
        instruction = outroMatch[0].trim();
      }

      intro = introPart;
      assertion = { label: "कथन (A)", body: aText };
      reason = { label: "कारण (R)", body: rText };
    }
  }

  // 3B. Match the following detection from text
  if (matchPairs.length === 0 && !assertion) {
    // 3B-i. Arrow-based match rows (including wrapped "A. ... ->\n1. ...")
    if (/(?:सूची|स्तम्भ|स्तंभ|List|Column|सुमेलित)/i.test(intro) && /(?:->|→|=>)/.test(intro)) {
      const arrowNorm = intro.replace(/(->|→|=>)\s*\n+\s*/g, "$1 ");
      const arrowLines = arrowNorm.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const extractedPairs: { left: string; right: string }[] = [];
      const nonArrowLines: string[] = [];
      arrowLines.forEach((line) => {
        const sepMatch = line.match(/\s*(?:->|→|=>)\s*/);
        if (sepMatch && sepMatch.index !== undefined) {
          const left = line.slice(0, sepMatch.index).trim();
          const right = line.slice(sepMatch.index + sepMatch[0].length).trim();
          if (left && right) {
            const isHeaderLine = /(?:सूची|स्तम्भ|स्तंभ|List|Column)/i.test(left) && /(?:सूची|स्तम्भ|स्तंभ|List|Column)/i.test(right) && !/^[A-Da-d1-4][.)]/.test(left);
            if (isHeaderLine) {
              leftTitle = left;
              rightTitle = right;
            } else {
              extractedPairs.push({ left, right });
            }
            return;
          }
        }
        nonArrowLines.push(line);
      });
      if (extractedPairs.length >= 2) {
        matchPairs = extractedPairs;
        intro = nonArrowLines.join("\n").trim();
      }
    }
  }

  if (matchPairs.length === 0 && !assertion) {
    // Match the actual list headers that precede list items (avoiding earlier mentions in the intro sentence)
    // Use [ \t]* so "(a)" / "(i)" on the next line is never swallowed as a subtitle.
    const l1HeaderRegex = /(?:^|\n|\s)(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–—]?\s*(?:I|1)\b(?:[ \t]*\(([^)\n]+)\))?[ \t]*[:\-–]?\s*(?=(?:[A-Da-d]\.|\([A-Da-d]\)|[1-9]\.|\([1-9]\)|\(i+\)|i+\.|\n))/i;
    const l1Match = intro.match(l1HeaderRegex);

    if (l1Match && typeof l1Match.index === "number") {
      const l1Start = l1Match.index;
      const l1ContentStart = l1Start + l1Match[0].length;
      if (l1Match[1]) leftTitle = `सूची-I (${l1Match[1].trim()})`;

      const afterL1 = intro.slice(l1ContentStart);
      const l2HeaderRegex = /(?:^|\n|\s)(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–—]?\s*(?:II|2)\b(?:[ \t]*\(([^)\n]+)\))?[ \t]*[:\-–]?\s*(?=(?:[1-9]\.|\([1-9]\)|\(i+\)|i+\.|[A-Da-d]\.|\([A-Da-d]\)|\n))/i;
      const l2Match = afterL1.match(l2HeaderRegex);

      if (l2Match && typeof l2Match.index === "number") {
        if (l2Match[1]) rightTitle = `सूची-II (${l2Match[1].trim()})`;

        const l1Text = afterL1.slice(0, l2Match.index).trim();
        const l2Raw = afterL1.slice(l2Match.index + l2Match[0].length).trim();

        const outroMatch = l2Raw.match(
          /(?:\n|\s)(?:सही\s+कूट|नीचे\s+दि(?:ये|ए)\s+गए\s+कूट|नीचे\s+दि(?:ये|ए)|कूट|उपर्युक्त|सूची\s*[-–—]?\s*(?:I|1)\s*को\s*सूची|Code|Select)[\s\S]*$/i
        );
        let l2Text = l2Raw;
        if (outroMatch && typeof outroMatch.index === "number") {
          l2Text = l2Raw.slice(0, outroMatch.index).trim();
          instruction = outroMatch[0].trim();
        }

        const splitItems = (t: string) => {
          const trimmed = t.trim();
          const lines = trimmed.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          if (lines.length >= 2) {
            return lines;
          }
          return trimmed
            .split(/\s+(?=\([a-dA-D1-9ivxIVX]+\)|[A-D]\.|[1-9]\.)/)
            .map((s) => s.trim())
            .filter(Boolean);
        };

        const l1Items = splitItems(l1Text);
        const l2Items = splitItems(l2Text);
        const max = Math.max(l1Items.length, l2Items.length);
        for (let i = 0; i < max; i++) {
          matchPairs.push({ left: l1Items[i] || "—", right: l2Items[i] || "—" });
        }

        intro = intro.slice(0, l1Start).trim();
      }
    }
  }

  // 3C. Numbered statements detection: 1. ... 2. ...
  if (statements.length === 0 && !assertion && matchPairs.length === 0) {
    const markerRegex = /(?:^|\n|\s)([1-9]\.|\([1-9]\)|\([a-d]\))\s+/g;
    const markers: { label: string; index: number; endIndex: number }[] = [];
    let match: RegExpExecArray | null;

    while ((match = markerRegex.exec(intro)) !== null) {
      markers.push({
        label: match[1],
        index: match.index + (match[0].startsWith("\n") || match[0].startsWith(" ") ? 1 : 0),
        endIndex: match.index + match[0].length,
      });
    }

    if (markers.length >= 2) {
      const introPart = intro.slice(0, markers[0].index).trim();
      const stmts: { label: string; body: string }[] = [];

      for (let i = 0; i < markers.length; i++) {
        const start = markers[i].endIndex;
        const end = i + 1 < markers.length ? markers[i + 1].index : intro.length;
        stmts.push({ label: markers[i].label, body: intro.slice(start, end).trim() });
      }

      const lastIdx = stmts.length - 1;
      const outroMatch = stmts[lastIdx].body.match(/(?:\n|\s)(?:उपर्युक्त|उपरोक्त|नीचे\s+दिए|सही\s+कूट|कूट|Which\s+of|Select)[\s\S]*$/i);
      if (outroMatch && outroMatch.index) {
        instruction = outroMatch[0].trim();
        stmts[lastIdx].body = stmts[lastIdx].body.slice(0, outroMatch.index).trim();
      }

      intro = introPart;
      statements = stmts.filter((s) => s.body.length > 0);
    }
  }

  return {
    intro,
    examBadge,
    assertion,
    reason,
    statements,
    matchPairs,
    leftTitle,
    rightTitle,
    instruction,
    sequenceItems,
    tableData,
    imageUrl,
  };
}

export function renderParsedQuestionHTML(
  rawText: string,
  fontSize: "normal" | "large" = "normal",
  question?: Question,
  qNum?: number
): string {
  const parsed = parseExamQuestion(rawText, question);
  let html = `<div class="q-parsed-wrapper">`;

  // Question Prompt / Intro (with Inline Question Number & Exam Badge)
  html += `
    <div class="q-text-block">
      ${typeof qNum === "number" ? `<span class="q-num-inline">${qNum}.</span>` : ""}
      <span class="q-text-inline">${escapeHTML(parsed.intro)}</span>
      ${parsed.examBadge ? `<span class="exam-tag">[${escapeHTML(parsed.examBadge)}]</span>` : ""}
    </div>
  `;

  // Assertion & Reason (कथन एवं कारण)
  if (parsed.assertion || parsed.reason) {
    html += `<div class="book-ar-box">`;
    if (parsed.assertion) {
      html += `<div class="ar-line"><span class="ar-tag">${escapeHTML(parsed.assertion.label)}:</span> <span class="ar-content">${escapeHTML(parsed.assertion.body)}</span></div>`;
    }
    if (parsed.reason) {
      html += `<div class="ar-line"><span class="ar-tag">${escapeHTML(parsed.reason.label)}:</span> <span class="ar-content">${escapeHTML(parsed.reason.body)}</span></div>`;
    }
    html += `</div>`;
  }

  // Multiple Statements (कथन 1, 2, 3)
  if (parsed.statements.length > 0) {
    html += `<div class="book-statements-box">`;
    parsed.statements.forEach((stmt) => {
      html += `<div class="stmt-item"><span class="stmt-tag">${escapeHTML(stmt.label)}</span> <span class="stmt-content">${escapeHTML(stmt.body)}</span></div>`;
    });
    html += `</div>`;
  }

  // Match the Following (सुमेलित कीजिए - Academic 2-Column Table)
  if (parsed.matchPairs.length > 0) {
    html += `
      <div class="book-match-container">
        <table class="book-match-table">
          <thead>
            <tr>
              <th>${escapeHTML(parsed.leftTitle)}</th>
              <th>${escapeHTML(parsed.rightTitle)}</th>
            </tr>
          </thead>
          <tbody>
    `;
    parsed.matchPairs.forEach((pair) => {
      html += `
        <tr>
          <td>${escapeHTML(pair.left || "—")}</td>
          <td>${escapeHTML(pair.right || "—")}</td>
        </tr>
      `;
    });
    html += `
          </tbody>
        </table>
      </div>
    `;
  }

  // Data Table
  if (parsed.tableData && Array.isArray(parsed.tableData.headers) && parsed.tableData.headers.length > 0) {
    const safeRows = Array.isArray(parsed.tableData.rows) ? parsed.tableData.rows : [];
    html += `
      <div class="book-table-container">
        <table class="book-match-table">
          <thead>
            <tr>
              ${parsed.tableData.headers.map((h) => `<th>${escapeHTML(String(h ?? ""))}</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${safeRows.map((row) => {
              const safeCells = Array.isArray(row) ? row : [];
              return `
                <tr>
                  ${safeCells.map((cell) => `<td>${escapeHTML(String(cell ?? ""))}</td>`).join("")}
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  // Instruction / Outro Prompt
  if (parsed.instruction) {
    html += `<div class="book-instruction">${escapeHTML(parsed.instruction)}</div>`;
  }

  // Sequence Items
  if (parsed.sequenceItems.length > 0) {
    html += `<div class="book-statements-box">`;
    parsed.sequenceItems.forEach((seq, idx) => {
      html += `<div class="stmt-item"><span class="stmt-tag">(${idx + 1})</span> <span class="stmt-content">${escapeHTML(seq)}</span></div>`;
    });
    html += `</div>`;
  }

  // Diagram / Image
  if (parsed.imageUrl) {
    html += `<div class="q-diagram-wrap"><img src="${escapeHTML(parsed.imageUrl)}" alt="Diagram" class="q-diagram-img" /></div>`;
  }

  html += `</div>`;
  return html;
}

/**
 * Accurately calculates realistic height requirements for a single question content block in pixels.
 * Accounts for 2-column book density, multi-tier options (1-line inline, 2x2 grid, or vertical),
 * assertion-reasons, match tables, and compact explanation boxes.
 */
function estimateQuestionHeight(
  q: Question,
  isSolutionsMode: boolean,
  isCompact: boolean,
  fontSize: "normal" | "large" = "normal"
): number {
  const fontMultiplier = fontSize === "large" ? 1.15 : 1.0;
  const charsPerLine = isCompact ? 38 : 65;
  const linePx = Math.round(15 * fontMultiplier);

  // 1. Question Text
  const text: string = q.text || (q as any).question || "";
  const linesCount = text.split("\n").reduce((acc: number, line: string) => {
    return acc + Math.max(1, Math.ceil(line.length / charsPerLine));
  }, 0);
  let totalHeight = linesCount * linePx;

  // 2. Structured Sub-elements
  const qAny = q as any;
  if (qAny.assertion || qAny.reason) {
    totalHeight += Math.round(30 * fontMultiplier);
  }
  if (Array.isArray(qAny.statements) && qAny.statements.length > 0) {
    totalHeight += qAny.statements.length * Math.round(16 * fontMultiplier);
  }
  if (qAny.matchTable || qAny.matchData || qAny.pairData) {
    const pairCount = (qAny.matchTable?.pairs || qAny.matchTable?.rows || qAny.matchData?.listI || []).length || 4;
    totalHeight += Math.round((16 + pairCount * 14) * fontMultiplier);
  }
  if (qAny.tableData && qAny.tableData.headers) {
    const rowCount = (qAny.tableData.rows || []).length;
    totalHeight += Math.round((16 + rowCount * 14) * fontMultiplier);
  }

  // 3. Multi-tier Options Grid
  const safeOptions = Array.isArray(q.options) && q.options.length > 0 ? q.options : [];
  if (safeOptions.length > 0) {
    const maxOptLen = Math.max(...safeOptions.map((o) => String(o || "").trim().length));
    if (safeOptions.length === 4 && maxOptLen <= 18) {
      // Tier 1: 1 single row (4-cols inline)
      totalHeight += Math.round(17 * fontMultiplier);
    } else if (maxOptLen <= 36) {
      // Tier 2: 2x2 grid (2 rows)
      totalHeight += Math.round(34 * fontMultiplier);
    } else {
      // Tier 3: Vertical list
      totalHeight += safeOptions.length * Math.round(17 * fontMultiplier);
    }
  }

  // 4. Solutions Mode: Compact Inline Answer & Explanation
  if (isSolutionsMode) {
    const expText = (q.explanation || "").trim();
    if (expText.length > 0) {
      const expLines = Math.ceil(expText.length / (charsPerLine - 4));
      totalHeight += Math.round((16 + expLines * 13) * fontMultiplier);
    } else {
      totalHeight += Math.round(18 * fontMultiplier);
    }
    if (q.importantFact) {
      totalHeight += Math.round(16 * fontMultiplier);
    }
  }

  // Margin and bottom divider
  totalHeight += 6;

  // Ultra-compact minimum height (35px for compact book mode, 45px for single col)
  return Math.max(isCompact ? 35 : 45, Math.round(totalHeight));
}

/**
 * Intelligent Page Chunking:
 * Dynamically groups question blocks into A4 page containers so that:
 * 1. Complete questions fit inside the page budget.
 * 2. Page breaks occur only between questions.
 * 3. 2-column mode packs 20-30 questions per page to minimize printing costs.
 */
export function chunkQuestionsIntoPages(
  questions: Question[],
  isSolutionsMode: boolean,
  isCompact: boolean,
  fontSize: "normal" | "large" = "normal"
): Question[][] {
  // Column height in A4 (297mm @ 96dpi = 1123px - ~118px overhead) = ~1005px.
  // In 2-column book mode, total usable height across both columns is ~2010px.
  const PAGE_HEIGHT_BUDGET = isCompact
    ? fontSize === "large"
      ? 1520
      : 1700
    : fontSize === "large"
    ? 760
    : 840;

  const pages: Question[][] = [];
  let currentChunk: Question[] = [];
  let currentHeight = 0;

  for (const q of questions) {
    const qHeight = estimateQuestionHeight(q, isSolutionsMode, isCompact, fontSize);

    // If adding this question exceeds current page budget, start a fresh page
    if (currentChunk.length > 0 && currentHeight + qHeight > PAGE_HEIGHT_BUDGET) {
      pages.push(currentChunk);
      currentChunk = [q];
      currentHeight = qHeight;
    } else {
      currentChunk.push(q);
      currentHeight += qHeight;
    }
  }

  if (currentChunk.length > 0) {
    pages.push(currentChunk);
  }

  return pages;
}

/**
 * Generate Complete Printable HTML matching DishaPYQ brand guidelines & A4 page boundaries
 */
export function generateDisha2020PDFHTML(
  questions: Question[],
  meta: {
    subjectTitle: string;
    chapterTitle?: string;
    topicTitle?: string;
    testTitle?: string;
    examName?: string;
    examYear?: string;
    filterType: "all" | "wrong" | "bookmarked";
    format: PDFFormatCard;
    layout: "single" | "compact";
    fontSize: "normal" | "large";
    colorMode?: "color" | "bw";
    includeCoverPage: boolean;
    showPageNumbers: boolean;
    showHeaderFooter: boolean;
    includeTestInstructions: boolean;
    includeSubjectTopicNames: boolean;
    includeBlankAnswerSheet: boolean;
    customTitle?: string;
    studentName?: string;
    rollNumber?: string;
    maxMarks?: number;
    durationMinutes?: number;
    instructionsText?: string;
    progressStore?: ProgressStore;
  }
): string {
  const subjectHeaderName = meta.subjectTitle || "GENERAL STUDIES";
  const topicOrSubName = meta.topicTitle || meta.chapterTitle || "Practice Question Paper";
  const documentHeaderTitle = meta.customTitle || meta.testTitle || "DishaPYQ • PRACTICE PAPER";
  const totalMarks = meta.maxMarks || (questions.length * 2);
  const durationMins = meta.durationMinutes || 60;
  const optionLetters = ["A", "B", "C", "D", "E"];

  const isSolutionsMode = meta.format === "detailed_solutions";
  const isCompact = meta.layout === "compact";
  const isBW = meta.colorMode === "bw";

  // Theme tokens: Editorial Royal Indigo + Warm Gold vs High-Contrast Black & White Print Mode
  const primaryAccent = isBW ? "#0F172A" : "#3730A3";
  const primaryBright = isBW ? "#000000" : "#4F46E5";
  const primaryDeep = isBW ? "#000000" : "#1E1B4B";
  const primarySoftBg = isBW ? "#F1F5F9" : "#EEF2FF";
  const warmAccent = isBW ? "#1E293B" : "#B45309";
  const warmSoftBg = isBW ? "#F4F2FA" : "#FFFBEB";
  const borderMain = isBW ? "#0F172A" : "#CBD5E1";
  const borderMuted = isBW ? "#94A3B8" : "#E2E8F0";
  const textMain = isBW ? "#000000" : "#0F172A";
  const textMuted = isBW ? "#334155" : "#475569";
  const correctText = isBW ? "#000000" : "#047857";
  const correctSoftBg = isBW ? "#E2E8F0" : "#ECFDF5";
  const pagePreviewBg = isBW ? "#E2E8F0" : "#E2E8F0";

  // Chunk questions into page buckets using fontSize parameter
  const questionPageBuckets = meta.format !== "answer_key"
    ? chunkQuestionsIntoPages(questions, isSolutionsMode, isCompact, meta.fontSize)
    : [];

  const hasCover = meta.includeCoverPage;
  const hasOMR = meta.format === "question_paper_omr" || meta.includeBlankAnswerSheet;
  const hasAnswerKey = meta.format === "answer_key";

  const questionPagesCount = questionPageBuckets.length;
  const answerKeyPagesCount = hasAnswerKey ? Math.ceil(questions.length / 100) : 0;
  const omrPagesCount = hasOMR ? 1 : 0;

  const totalDocumentPages =
    (hasCover ? 1 : 0) +
    (hasAnswerKey ? answerKeyPagesCount : questionPagesCount + omrPagesCount);

  let currentOverallPageNum = 1;

  // 1. COVER PAGE HTML
  let coverPageHTML = "";
  if (hasCover) {
    const coverPageNumberStr = meta.showPageNumbers ? `Page ${currentOverallPageNum} of ${totalDocumentPages}` : "";
    currentOverallPageNum++;

    coverPageHTML = `
      <section class="a4-page cover-page">
        <div class="cover-frame">
          <!-- Top Editorial Masthead -->
          <div class="cover-top-header">
            <div class="cover-logo-row">
              <div class="cover-logo-icon">
                <svg viewBox="0 0 200 200" class="logo-svg">
                  <circle cx="100" cy="95" r="56" fill="${primarySoftBg}" stroke="${primaryAccent}" stroke-width="6" />
                  <rect x="44" y="76" width="112" height="44" rx="12" fill="${primaryAccent}" />
                  <text x="100" y="106" text-anchor="middle" fill="#FFFFFF" font-size="24" font-weight="700" font-family="IBM Plex Sans, sans-serif">PYQ</text>
                </svg>
              </div>
              <div>
                <div class="cover-brand-name">DISHA <span style="color:${primaryBright};">PYQ</span></div>
                <div class="cover-brand-sub">Rajasthan Competitive Exams Edition</div>
              </div>
            </div>

            <div class="cover-top-stack">
              <span class="cover-edition-pill">RPSC • RSMSSB • CET • REET</span>
              <span class="cover-edition-meta">Precision Question Bank</span>
            </div>
          </div>

          <!-- Framed Hero Title Card -->
          <div class="cover-hero-title-box">
            <div class="cover-tag-badge">OFFICIAL PRACTICE WORKBOOK</div>
            <h1 class="cover-main-title">${escapeHTML(documentHeaderTitle)}</h1>
            <div class="cover-subtitle-pill">${escapeHTML(subjectHeaderName)} • ${escapeHTML(topicOrSubName)}</div>
            ${meta.examName ? `<div class="cover-exam-chip">Exam Focus: ${escapeHTML(meta.examName)}${meta.examYear ? ` (${escapeHTML(meta.examYear)})` : ""}</div>` : ""}
          </div>

          <!-- 3 Stat Cards -->
          <div class="cover-stats-row">
            <div class="cover-stat-card">
              <div class="stat-top-bar"></div>
              <div class="stat-icon blue-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
              </div>
              <div class="stat-num">${questions.length}</div>
              <div class="stat-lbl">TOTAL QUESTIONS</div>
            </div>

            <div class="cover-stat-card">
              <div class="stat-top-bar"></div>
              <div class="stat-icon blue-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              </div>
              <div class="stat-num">${durationMins}</div>
              <div class="stat-lbl">TIME (MINUTES)</div>
            </div>

            <div class="cover-stat-card">
              <div class="stat-top-bar stat-top-bar-warm"></div>
              <div class="stat-icon orange-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/></svg>
              </div>
              <div class="stat-num">${totalMarks}</div>
              <div class="stat-lbl">MAXIMUM MARKS</div>
            </div>
          </div>

          ${
            meta.includeTestInstructions
              ? `
          <!-- Instructions Card -->
          <div class="cover-instructions-box">
            <div class="cover-inst-header">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="${primaryAccent}" stroke-width="2.3"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
              <span>Important Exam Instructions (महत्वपूर्ण निर्देश)</span>
            </div>
            <ol class="cover-inst-list">
              <li>प्रत्येक प्रश्न के चार/पाँच विकल्प दिए गए हैं, जिनमें से केवल एक सही उत्तर है।</li>
              <li>सभी प्रश्न समान अंकों के हैं। उत्तर चिह्नित करने से पहले प्रश्न को ध्यानपूर्वक पढ़ें।</li>
              <li>सटीक स्व-मूल्यांकन के लिए निर्धारित समय-सीमा का पालन करें।</li>
              <li>नियमित अभ्यास और त्वरित पुनरावृत्ति (Revision) शीर्ष रैंक की कुंजी है।</li>
            </ol>
          </div>
          `
              : ""
          }

          <!-- Student Personalization Box (If present) -->
          ${
            meta.studentName || meta.rollNumber
              ? `
              <div class="candidate-info-strip">
                <div><strong>Candidate Name:</strong> ${escapeHTML(meta.studentName || "____________________")}</div>
                <div><strong>Roll Number:</strong> ${escapeHTML(meta.rollNumber || "____________________")}</div>
              </div>
            `
              : ""
          }

          <!-- Clean Editorial Cover Footer -->
          <div class="cover-footer-bar">
            <div class="cover-foot-tag"><a href="https://dishapyq.online" style="color: #6D28D9; font-weight: 700; text-decoration: none;">DishaPYQ</a> • ${escapeHTML(meta.instructionsText || "Precision Exam Preparation (dishapyq.online)")}</div>
            ${coverPageNumberStr ? `<div class="cover-foot-num">${coverPageNumberStr}</div>` : ""}
          </div>
        </div>
      </section>
    `;
  }

  // 2. QUESTION PAGES HTML
  let questionPagesHTML = "";
  let currentQuestionIndex = 0;
  let lastSectionKey = "";

  if (meta.format !== "answer_key") {
    questionPageBuckets.forEach((bucket, bIdx) => {
      const pageNumberStr = meta.showPageNumbers ? `Page ${currentOverallPageNum} of ${totalDocumentPages}` : "";
      currentOverallPageNum++;

      const questionsMarkup = bucket
        .map((q) => {
          currentQuestionIndex++;
          const qNum = currentQuestionIndex;

          // Section Arrangement Header (Chapter • Topic) when Subject/Topic grouping is active
          let sectionDividerMarkup = "";
          if (meta.includeSubjectTopicNames) {
            const chLabel = String((q as any).chapterTitle || "").trim();
            const topLabel = String((q as any).topicTitle || "").trim();
            const secKey = `${chLabel}::${topLabel}`;
            if ((chLabel || topLabel) && secKey !== lastSectionKey) {
              lastSectionKey = secKey;
              const labelText = chLabel && topLabel && chLabel !== topLabel
                ? `${chLabel}  ›  ${topLabel}`
                : (topLabel || chLabel);
              sectionDividerMarkup = `
                <div class="section-divider-pill">
                  <span class="section-divider-dot"></span>
                  <span class="section-divider-text">${escapeHTML(labelText)}</span>
                </div>
              `;
            }
          }

          // Options Markup with Multi-tier Book Layout
          const safeOptions = Array.isArray(q.options) && q.options.length > 0
            ? q.options
            : (q && typeof (q as any).options === "string"
                ? [(q as any).options]
                : ["Option A", "Option B", "Option C", "Option D"]);

          const maxOptLen = Math.max(...safeOptions.map((o) => String(o || "").trim().length));
          const optionLayoutClass =
            safeOptions.length === 4 && maxOptLen <= 18
              ? "opts-inline-four"
              : maxOptLen <= 38
              ? "opts-two-by-two"
              : "opts-vertical";

          const optionsMarkup = safeOptions
            .map((opt, oIdx) => {
              const isCorrect = oIdx === q.correctIndex;
              const letter = optionLetters[oIdx] || "A";
              const isSolutionHighlighted = isSolutionsMode && isCorrect;

              return `
                <div class="opt-item ${isSolutionHighlighted ? "opt-item-correct" : ""}">
                  <span class="opt-lbl">(${letter})</span>
                  <span class="opt-txt">${escapeHTML(opt || "")}</span>
                </div>
              `;
            })
            .join("");

          // Explanation Box (Solutions mode only - Editorial Academic Style)
          let explanationMarkup = "";
          if (isSolutionsMode) {
            const expText = q.explanation && q.explanation.trim().length > 0
              ? q.explanation
              : "";
            const correctLetter = typeof q.correctIndex === "number" ? optionLetters[q.correctIndex] || "A" : "A";

            explanationMarkup = `
              <div class="book-exp-box">
                <div class="exp-ans-line">
                  <span class="exp-ans-tag">[उत्तर: (${correctLetter})]</span>
                  <span class="exp-body">${escapeHTML(expText || "उत्तर की विस्तृत व्याख्या उपलब्ध नहीं है।")}</span>
                </div>
                ${
                  q.importantFact
                    ? `
                    <div class="exp-fact-line">
                      <span class="fact-tag">★ मुख्य तथ्य:</span>
                      <span class="fact-body">${escapeHTML(q.importantFact)}</span>
                    </div>
                  `
                    : ""
                }
              </div>
            `;
          }

          return `
            ${sectionDividerMarkup}
            <article class="mcq-card">
              ${renderParsedQuestionHTML(q.text, meta.fontSize, q, qNum)}
              <div class="${optionLayoutClass}">
                ${optionsMarkup}
              </div>
              ${explanationMarkup}
            </article>
          `;
        })
        .join("");

      questionPagesHTML += `
        <section class="a4-page question-page">
          ${
            meta.showHeaderFooter
              ? `
          <header class="paper-top-header">
            <div class="logo-wrapper">
              <svg viewBox="0 0 200 200" class="header-logo-svg">
                <circle cx="100" cy="95" r="52" fill="${primarySoftBg}" stroke="${primaryAccent}" stroke-width="8" />
                <rect x="48" y="80" width="104" height="42" rx="12" fill="${primaryAccent}" />
                <text x="100" y="108" text-anchor="middle" fill="#FFFFFF" font-size="22" font-weight="700" font-family="IBM Plex Sans, sans-serif">PYQ</text>
              </svg>
              <div class="header-brand-name">DISHA <span style="color:${primaryBright};">PYQ</span></div>
            </div>
            <div class="header-right-title">
              <div class="hdr-main-title">${escapeHTML(documentHeaderTitle)}</div>
              <div class="hdr-sub">${escapeHTML(subjectHeaderName)}${meta.includeSubjectTopicNames && topicOrSubName ? ` • ${escapeHTML(topicOrSubName)}` : ""}</div>
            </div>
          </header>
          `
              : ""
          }

          ${
            !hasCover && bIdx === 0
              ? `
            <div class="first-page-exam-strip">
              <div class="exam-strip-title">${escapeHTML(documentHeaderTitle)}</div>
              <div class="exam-strip-details">
                <span><strong>विषय:</strong> ${escapeHTML(subjectHeaderName)}</span>
                ${meta.includeSubjectTopicNames && topicOrSubName ? `<span><strong>अध्याय/टॉपिक:</strong> ${escapeHTML(topicOrSubName)}</span>` : ""}
                <span><strong>कुल प्रश्न:</strong> ${questions.length}</span>
                <span><strong>समय:</strong> ${durationMins} मिनट</span>
                <span><strong>पूर्णांक:</strong> ${totalMarks}</span>
              </div>
            </div>
          `
              : ""
          }

          <main class="page-main-content ${isCompact ? "book-two-col" : ""}">
            ${questionsMarkup}
          </main>

          ${
            meta.showHeaderFooter || pageNumberStr
              ? `
          <footer class="paper-footer">
            <span>${meta.showHeaderFooter ? `Practiced on <a href="https://dishapyq.online" style="color: #6D28D9; font-weight: 700; text-decoration: none;">DishaPYQ</a> • ${escapeHTML(meta.instructionsText || "Precision Exam Practice")}` : `<a href="https://dishapyq.online" style="color: #6D28D9; font-weight: 700; text-decoration: none;">DishaPYQ</a>`}</span>
            ${pageNumberStr ? `<span class="footer-page-num">${pageNumberStr}</span>` : ""}
          </footer>
          `
              : ""
          }
        </section>
      `;
    });
  }

  // 3. BLANK ANSWER SHEET (OMR) PAGE
  let omrPageHTML = "";
  if (hasOMR) {
    const pageNumberStr = meta.showPageNumbers ? `Page ${currentOverallPageNum} of ${totalDocumentPages}` : "";
    currentOverallPageNum++;

    const halfCount = Math.ceil(questions.length / 2);
    let leftRowsHTML = "";
    let rightRowsHTML = "";

    for (let i = 0; i < halfCount; i++) {
      const qNumLeft = i + 1;
      leftRowsHTML += `
        <tr>
          <td class="omr-qnum">${qNumLeft}</td>
          <td><span class="omr-bubble">A</span></td>
          <td><span class="omr-bubble">B</span></td>
          <td><span class="omr-bubble">C</span></td>
          <td><span class="omr-bubble">D</span></td>
        </tr>
      `;

      const qNumRight = i + 1 + halfCount;
      if (qNumRight <= questions.length) {
        rightRowsHTML += `
          <tr>
            <td class="omr-qnum">${qNumRight}</td>
            <td><span class="omr-bubble">A</span></td>
            <td><span class="omr-bubble">B</span></td>
            <td><span class="omr-bubble">C</span></td>
            <td><span class="omr-bubble">D</span></td>
          </tr>
        `;
      }
    }

    omrPageHTML = `
      <section class="a4-page omr-page">
        <header class="paper-top-header">
          <div class="logo-wrapper">
            <svg viewBox="0 0 200 200" class="header-logo-svg">
              <circle cx="100" cy="95" r="52" fill="${primarySoftBg}" stroke="${primaryAccent}" stroke-width="6" />
              <rect x="48" y="80" width="104" height="42" rx="12" fill="${primaryAccent}" />
              <text x="100" y="108" text-anchor="middle" fill="#FFFFFF" font-size="22" font-weight="700" font-family="IBM Plex Sans, sans-serif">PYQ</text>
            </svg>
            <div class="header-brand-name">DISHA <span style="color:${primaryBright};">PYQ</span></div>
          </div>
          <div class="header-right-title">
            <div class="hdr-main-title">RESPONSE SHEET (OMR)</div>
            <div class="hdr-sub">${escapeHTML(subjectHeaderName)} • PRACTICE TEST</div>
          </div>
        </header>

        <div class="omr-fields-card">
          <div class="omr-field-row">
            <div><strong>Candidate Name:</strong> ${escapeHTML(meta.studentName || "____________________________")}</div>
            <div><strong>Roll No:</strong> ${escapeHTML(meta.rollNumber || "_______________")}</div>
          </div>
          <div class="omr-field-row" style="margin-top:6px;">
            <div><strong>Date:</strong> _______________</div>
            <div><strong>Subject:</strong> ${escapeHTML(subjectHeaderName)}</div>
          </div>
        </div>

        <div class="omr-grid-two-col">
          <table class="omr-table">
            <thead>
              <tr><th>Q.No.</th><th>A</th><th>B</th><th>C</th><th>D</th></tr>
            </thead>
            <tbody>${leftRowsHTML}</tbody>
          </table>

          <table class="omr-table">
            <thead>
              <tr><th>Q.No.</th><th>A</th><th>B</th><th>C</th><th>D</th></tr>
            </thead>
            <tbody>${rightRowsHTML}</tbody>
          </table>
        </div>

        <footer class="paper-footer">
          <span>Practiced on <a href="https://dishapyq.online" style="color: #6D28D9; font-weight: 700; text-decoration: none;">DishaPYQ</a> • Official Response Sheet</span>
          ${pageNumberStr ? `<span class="footer-page-num">${pageNumberStr}</span>` : ""}
        </footer>
      </section>
    `;
  }

  // 4. ANSWER KEY PAGE (5-Column Ultra-Dense Book Grid - up to 100 Qs per page)
  let answerKeyPageHTML = "";
  if (hasAnswerKey) {
    const questionsPerKeyPage = 100;
    const keyPagesCount = Math.ceil(questions.length / questionsPerKeyPage);

    for (let pIdx = 0; pIdx < keyPagesCount; pIdx++) {
      const pageNumberStr = meta.showPageNumbers ? `Page ${currentOverallPageNum} of ${totalDocumentPages}` : "";
      currentOverallPageNum++;

      const pageQuestions = questions.slice(pIdx * questionsPerKeyPage, (pIdx + 1) * questionsPerKeyPage);
      const totalInPage = pageQuestions.length;
      const numCols = Math.min(5, Math.max(2, Math.ceil(totalInPage / 20)));
      const rowsPerCol = Math.ceil(totalInPage / numCols);

      let colsHTML = "";
      for (let c = 0; c < numCols; c++) {
        const colStart = c * rowsPerCol;
        const colEnd = Math.min(colStart + rowsPerCol, totalInPage);
        if (colStart >= totalInPage) break;

        let rowsHTML = "";
        for (let r = colStart; r < colEnd; r++) {
          const actualQIndex = pIdx * questionsPerKeyPage + r;
          const qObj = questions[actualQIndex];
          const ansLetter = qObj && typeof qObj.correctIndex === "number" ? optionLetters[qObj.correctIndex] || "—" : "—";
          rowsHTML += `
            <tr>
              <td class="ans-qnum">${actualQIndex + 1}</td>
              <td class="ans-val">${ansLetter}</td>
            </tr>
          `;
        }

        colsHTML += `
          <div class="ans-key-col">
            <table class="ans-col-table">
              <thead>
                <tr><th>प्र.सं.</th><th>उत्तर</th></tr>
              </thead>
              <tbody>
                ${rowsHTML}
              </tbody>
            </table>
          </div>
        `;
      }

      answerKeyPageHTML += `
        <section class="a4-page answer-key-page">
          <header class="paper-top-header">
            <div class="logo-wrapper">
              <svg viewBox="0 0 200 200" class="header-logo-svg">
                <circle cx="100" cy="95" r="52" fill="${primarySoftBg}" stroke="${primaryAccent}" stroke-width="6" />
                <rect x="48" y="80" width="104" height="42" rx="12" fill="${primaryAccent}" />
                <text x="100" y="108" text-anchor="middle" fill="#FFFFFF" font-size="22" font-weight="700" font-family="IBM Plex Sans, sans-serif">PYQ</text>
              </svg>
              <div class="header-brand-name">DISHA <span style="color:${primaryBright};">PYQ</span></div>
            </div>
            <div class="header-right-title">
              <div class="hdr-main-title">OFFICIAL ANSWER KEY (उत्तरमाला)</div>
              <div class="hdr-sub">${escapeHTML(subjectHeaderName)} • ${escapeHTML(topicOrSubName)}</div>
            </div>
          </header>

          <main class="page-main-content">
            <div class="ans-key-grid-5" style="grid-template-columns: repeat(${numCols}, 1fr);">
              ${colsHTML}
            </div>
          </main>

          <footer class="paper-footer">
            <span>Practiced on <a href="https://dishapyq.online" style="color: #6D28D9; font-weight: 700; text-decoration: none;">DishaPYQ</a> • Verified Answer Key</span>
            ${pageNumberStr ? `<span class="footer-page-num">${pageNumberStr}</span>` : ""}
          </footer>
        </section>
      `;
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${escapeHTML(documentHeaderTitle)} - DishaPYQ PDF</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    @page {
      size: A4 portrait;
      margin: 0;
    }

    body {
      font-family: 'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, -apple-system, sans-serif;
      font-size: ${meta.fontSize === "large" ? "11.2pt" : "10pt"};
      line-height: 1.4;
      color: ${textMain};
      background-color: ${pagePreviewBg};
      padding: 12px 0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .a4-page {
      width: 190mm;
      min-height: 268mm;
      height: auto;
      box-sizing: border-box;
      background: #FFFFFF;
      margin: 0 auto 14px auto;
      padding: 7.5mm 8.5mm;
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border: 1px solid ${borderMuted};
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
      page-break-after: always;
      break-after: page;
    }

    @media print {
      body {
        background: #FFFFFF;
        padding: 0;
      }
      .a4-page {
        margin: 0;
        width: 210mm;
        height: 297mm;
        max-height: 297mm;
        padding: 7.5mm 8.5mm;
        border: none;
        box-shadow: none;
        page-break-after: always;
        break-after: page;
      }
    }

    /* First Page Exam Strip (When Cover Page is disabled) */
    .first-page-exam-strip {
      border: 1.5px solid ${primaryAccent};
      border-top: 3.5px solid ${primaryAccent};
      background: ${primarySoftBg};
      border-radius: 12px;
      padding: 5px 10px;
      margin-bottom: 7px;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .exam-strip-title {
      font-size: 10.5pt;
      font-weight: 700;
      color: ${primaryDeep};
      text-align: center;
      letter-spacing: -0.2px;
    }

    .exam-strip-details {
      display: flex;
      justify-content: space-around;
      flex-wrap: wrap;
      gap: 2px 12px;
      font-size: 7.8pt;
      color: ${textMain};
      font-weight: 600;
      border-top: 0.5px solid ${borderMuted};
      padding-top: 3px;
    }

    /* Section Arrangement Divider (Chapter › Topic) */
    .section-divider-pill {
      display: flex;
      align-items: center;
      gap: 6px;
      background: ${primarySoftBg};
      border: 1px solid ${borderMain};
      border-radius: 12px;
      padding: 3.5px 9px;
      margin: 4px 0 4px 0;
      break-after: avoid;
      page-break-after: avoid;
    }

    .section-divider-dot {
      width: 6px;
      height: 6px;
      border-radius: 999px;
      background: ${warmAccent};
      flex-shrink: 0;
    }

    .section-divider-text {
      font-size: 8.2pt;
      font-weight: 700;
      color: ${primaryDeep};
      letter-spacing: 0.1px;
    }

    /* COVER PAGE STYLES (Editorial Frame) */
    .cover-page {
      padding: 8mm;
    }

    .cover-frame {
      flex: 1;
      border: 1.5px solid ${borderMain};
      border-top: 5px solid ${primaryAccent};
      border-radius: 12px;
      padding: 16px 18px 14px 18px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: #FFFFFF;
    }

    .cover-top-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 12px;
      border-bottom: 1px solid ${borderMuted};
    }

    .cover-logo-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .cover-logo-icon {
      width: 48px;
      height: 48px;
      flex-shrink: 0;
    }

    .logo-svg {
      width: 100%;
      height: 100%;
    }

    .cover-brand-name {
      font-size: 20pt;
      font-weight: 700;
      color: ${primaryDeep};
      letter-spacing: -0.5px;
      line-height: 1;
    }

    .cover-brand-sub {
      font-size: 7.5pt;
      font-weight: 700;
      color: ${textMuted};
      margin-top: 3px;
      letter-spacing: 0.3px;
    }

    .cover-top-stack {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 3px;
    }

    .cover-edition-pill {
      font-size: 7pt;
      font-weight: 700;
      color: ${primaryAccent};
      background: ${primarySoftBg};
      border: 1px solid ${borderMuted};
      padding: 3px 9px;
      border-radius: 999px;
      letter-spacing: 0.6px;
    }

    .cover-edition-meta {
      font-size: 7pt;
      font-weight: 700;
      color: ${textMuted};
      letter-spacing: 0.4px;
    }

    .cover-hero-title-box {
      text-align: center;
      background: ${primarySoftBg};
      border: 1px solid ${borderMuted};
      border-radius: 12px;
      padding: 20px 16px;
      margin: 10px 0;
    }

    .cover-tag-badge {
      display: inline-block;
      font-size: 7.5pt;
      font-weight: 700;
      color: #FFFFFF;
      background: ${primaryAccent};
      padding: 4px 14px;
      border-radius: 999px;
      letter-spacing: 1px;
      margin-bottom: 10px;
    }

    .cover-main-title {
      font-size: 23pt;
      font-weight: 700;
      color: ${primaryDeep};
      letter-spacing: -0.4px;
      line-height: 1.2;
    }

    .cover-subtitle-pill {
      display: inline-block;
      font-size: 10.5pt;
      font-weight: 700;
      color: ${primaryAccent};
      background: #FFFFFF;
      padding: 6px 16px;
      border-radius: 999px;
      border: 1px solid ${borderMain};
      margin-top: 10px;
    }

    .cover-exam-chip {
      margin-top: 8px;
      font-size: 8.5pt;
      font-weight: 700;
      color: ${warmAccent};
    }

    /* Stats Cards */
    .cover-stats-row {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin: 8px 0;
    }

    .cover-stat-card {
      position: relative;
      overflow: hidden;
      background: #FFFFFF;
      border: 1px solid ${borderMain};
      border-radius: 12px;
      padding: 12px 8px 10px 8px;
      text-align: center;
    }

    .stat-top-bar {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3.5px;
      background: ${primaryAccent};
    }

    .stat-top-bar-warm {
      background: ${warmAccent};
    }

    .blue-icon { color: ${primaryAccent}; }
    .orange-icon { color: ${warmAccent}; }

    .stat-num {
      font-size: 21pt;
      font-weight: 700;
      color: ${primaryDeep};
      line-height: 1.1;
      margin-top: 3px;
      font-variant-numeric: tabular-nums;
    }

    .stat-lbl {
      font-size: 7.2pt;
      font-weight: 700;
      color: ${textMuted};
      letter-spacing: 0.6px;
      margin-top: 3px;
    }

    /* Instructions Box */
    .cover-instructions-box {
      background: #F4F2FA;
      border: 1px solid ${borderMuted};
      border-left: 3.5px solid ${primaryAccent};
      border-radius: 12px;
      padding: 11px 14px;
      margin: 6px 0;
    }

    .cover-inst-header {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 9.5pt;
      font-weight: 700;
      color: ${primaryDeep};
      margin-bottom: 6px;
    }

    .cover-inst-list {
      padding-left: 18px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 8.5pt;
      color: ${textMain};
      font-weight: 600;
    }

    .candidate-info-strip {
      display: flex;
      justify-content: space-between;
      background: ${primarySoftBg};
      border: 1px solid ${primaryAccent};
      padding: 8px 14px;
      border-radius: 12px;
      font-size: 8.5pt;
      color: ${primaryDeep};
      margin-top: 6px;
    }

    .cover-footer-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: ${primaryDeep};
      color: #FFFFFF;
      padding: 9px 14px;
      border-radius: 12px;
      font-size: 8.2pt;
      font-weight: 700;
      margin-top: 8px;
    }

    .cover-foot-tag { color: #FFFFFF; }
    .cover-foot-num {
      background: rgba(255, 255, 255, 0.18);
      padding: 2px 10px;
      border-radius: 999px;
      font-weight: 700;
    }

    /* QUESTION PAGE STYLES */
    .paper-top-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1.5px solid ${primaryAccent};
      padding-bottom: 5px;
      margin-bottom: 7px;
    }

    .logo-wrapper {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .header-logo-svg {
      width: 22px;
      height: 22px;
    }

    .header-brand-name {
      font-size: 12.5pt;
      font-weight: 700;
      color: ${primaryDeep};
      letter-spacing: -0.3px;
    }

    .header-right-title {
      text-align: right;
    }

    .hdr-main-title {
      font-size: 9pt;
      font-weight: 700;
      color: ${primaryAccent};
      letter-spacing: 0.2px;
    }

    .hdr-sub {
      font-size: 7.4pt;
      font-weight: 700;
      color: ${textMuted};
    }

    .page-main-content {
      flex: 1;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .page-main-content.book-two-col {
      display: block;
      column-count: 2;
      column-gap: 5.5mm;
      column-rule: 1px solid ${borderMuted};
    }

    .page-main-content.book-two-col .mcq-card {
      display: inline-block;
      width: 100%;
      margin-bottom: 5px;
      padding-bottom: 5px;
    }

    /* MCQ CARD */
    .mcq-card {
      padding-bottom: 5px;
      border-bottom: 0.5px dashed ${borderMuted};
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .mcq-card:last-child {
      border-bottom: none;
    }

    .q-text-block {
      font-size: ${meta.fontSize === "large" ? "11pt" : "9.8pt"};
      font-weight: 700;
      line-height: 1.44;
      color: ${textMain};
      margin-bottom: 4px;
      text-align: left;
    }

    .q-num-inline {
      display: inline-block;
      font-weight: 700;
      color: ${primaryAccent};
      background: ${primarySoftBg};
      border-radius: 4px;
      padding: 0 4px;
      margin-right: 4px;
      font-size: ${meta.fontSize === "large" ? "10.8pt" : "9.6pt"};
    }

    .q-text-inline {
      font-weight: 700;
    }

    .exam-tag {
      display: inline-block;
      font-size: 7.4pt;
      font-weight: 700;
      color: ${warmAccent};
      background: ${warmSoftBg};
      border: 0.5px solid ${borderMuted};
      padding: 0px 5px;
      border-radius: 3px;
      margin-left: 4px;
      vertical-align: middle;
      white-space: nowrap;
    }

    /* Assertion & Reason (कथन एवं कारण) */
    .book-ar-box {
      background: #F4F2FA;
      border: 0.5px solid ${borderMuted};
      border-left: 2.5px solid ${primaryAccent};
      border-radius: 4px;
      padding: 4px 7px;
      margin: 4px 0 5px 0;
      font-size: ${meta.fontSize === "large" ? "10.4pt" : "9.3pt"};
      line-height: 1.38;
    }

    .ar-line {
      margin-bottom: 2px;
    }

    .ar-line:last-child {
      margin-bottom: 0;
    }

    .ar-tag {
      font-weight: 700;
      color: ${primaryAccent};
    }

    .ar-content {
      color: ${textMain};
      font-weight: 600;
    }

    /* Multiple Statements (कथन 1, 2, 3) */
    .book-statements-box {
      margin: 4px 0 5px 2px;
      padding-left: 6px;
      border-left: 1.5px solid ${borderMuted};
      font-size: ${meta.fontSize === "large" ? "10.4pt" : "9.3pt"};
      line-height: 1.38;
    }

    .stmt-item {
      margin-bottom: 2px;
    }

    .stmt-tag {
      font-weight: 700;
      color: ${primaryAccent};
    }

    .stmt-content {
      color: ${textMain};
      font-weight: 600;
    }

    /* Match the Following Table (सुमेलित कीजिए) */
    .book-match-container {
      margin: 4px 0 5px 0;
    }

    .book-match-table {
      width: 100%;
      border-collapse: collapse;
      font-size: ${meta.fontSize === "large" ? "10pt" : "9pt"};
      line-height: 1.34;
    }

    .book-match-table th, .book-match-table td {
      border: 0.5px solid ${borderMuted};
      padding: 3px 6px;
      vertical-align: middle;
    }

    .book-match-table th {
      background: ${primarySoftBg};
      color: ${primaryDeep};
      font-weight: 700;
      text-align: center;
      font-size: 8.6pt;
    }

    .book-match-table td {
      color: ${textMain};
      font-weight: 600;
    }

    .book-instruction {
      font-size: 9pt;
      font-weight: 700;
      color: ${primaryAccent};
      margin: 3px 0 2px 0;
    }

    .q-diagram-wrap {
      text-align: center;
      margin: 4px 0;
    }

    .q-diagram-img {
      max-width: 100%;
      max-height: 140px;
      object-fit: contain;
    }

    /* Multi-Tier Options Layout */
    .opts-inline-four {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 3px 6px;
      margin: 4px 0 2px 0;
      font-size: ${meta.fontSize === "large" ? "10.4pt" : "9.3pt"};
    }

    .opts-two-by-two {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3px 8px;
      margin: 4px 0 2px 0;
      font-size: ${meta.fontSize === "large" ? "10.4pt" : "9.3pt"};
    }

    .opts-vertical {
      display: flex;
      flex-direction: column;
      gap: 3px;
      margin: 4px 0 2px 0;
      font-size: ${meta.fontSize === "large" ? "10.4pt" : "9.3pt"};
    }

    .opt-item {
      display: flex;
      align-items: baseline;
      gap: 3.5px;
      color: ${textMain};
      font-weight: 600;
      line-height: 1.34;
    }

    .opt-lbl {
      font-weight: 700;
      color: ${primaryAccent};
      flex-shrink: 0;
      font-size: 0.94em;
    }

    .opt-txt {
      word-break: break-word;
    }

    .opt-item-correct {
      color: ${correctText};
      background: ${correctSoftBg};
      border-radius: 4px;
      padding: 1px 4px;
      font-weight: 700;
    }

    .opt-item-correct .opt-lbl {
      color: ${correctText};
    }

    /* Solutions Mode Book-Style Explanation Box */
    .book-exp-box {
      margin-top: 5px;
      padding: 5px 8px;
      background: #F4F2FA;
      border: 0.5px solid ${borderMuted};
      border-left: 2.5px solid ${correctText};
      border-radius: 4px;
      font-size: ${meta.fontSize === "large" ? "9.8pt" : "8.8pt"};
      line-height: 1.38;
      color: ${textMain};
    }

    .exp-ans-line {
      font-weight: 600;
    }

    .exp-ans-tag {
      display: inline-block;
      font-weight: 700;
      color: ${correctText};
      background: ${correctSoftBg};
      padding: 0 4px;
      border-radius: 3px;
      margin-right: 4px;
    }

    .exp-fact-line {
      margin-top: 3px;
      padding-top: 2px;
      border-top: 0.5px dashed ${borderMuted};
      color: ${warmAccent};
      font-weight: 600;
    }

    .fact-tag {
      font-weight: 700;
      color: ${warmAccent};
    }

    /* OMR Sheet */
    .omr-fields-card {
      background: ${primarySoftBg};
      border: 1px solid ${borderMain};
      border-radius: 12px;
      padding: 10px 14px;
      margin-bottom: 12px;
      font-size: 9pt;
      font-weight: 600;
      color: ${primaryDeep};
    }

    .omr-field-row {
      display: flex;
      justify-content: space-between;
    }

    .omr-grid-two-col {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .omr-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.5pt;
    }

    .omr-table th, .omr-table td {
      border: 0.5px solid ${borderMuted};
      padding: 3.5px 5px;
      text-align: center;
    }

    .omr-table tbody tr:nth-child(even) {
      background: #F4F2FA;
    }

    .omr-table th {
      background: ${primaryDeep};
      color: #FFFFFF;
      font-weight: 700;
    }

    .omr-qnum {
      font-weight: 700;
      color: ${primaryDeep};
      background: ${primarySoftBg};
      width: 40px;
    }

    .omr-bubble {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 14px;
      height: 14px;
      border-radius: 999px;
      border: 1px solid ${primaryAccent};
      font-size: 6.5pt;
      font-weight: 700;
      color: ${primaryAccent};
    }

    /* Answer Key 5-Column Grid */
    .ans-key-grid-5 {
      display: grid;
      gap: 6px;
      margin-top: 6px;
    }

    .ans-key-col {
      flex: 1;
    }

    .ans-col-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 7.8pt;
    }

    .ans-col-table th, .ans-col-table td {
      border: 0.5px solid ${borderMuted};
      padding: 2px 4px;
      text-align: center;
    }

    .ans-col-table tbody tr:nth-child(even) {
      background: #F4F2FA;
    }

    .ans-col-table th {
      background: ${primaryDeep};
      color: #FFFFFF;
      font-weight: 700;
      font-size: 7.2pt;
    }

    .ans-col-table .ans-qnum {
      background: ${primarySoftBg};
      font-weight: 700;
      color: ${textMain};
      width: 48%;
    }

    .ans-col-table .ans-val {
      font-weight: 700;
      color: ${primaryAccent};
      width: 52%;
    }

    /* Footer */
    .paper-footer {
      border-top: 0.5px solid ${borderMuted};
      padding-top: 4px;
      margin-top: 6px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 7.4pt;
      font-weight: 700;
      color: ${textMuted};
    }

    .footer-page-num {
      font-weight: 700;
      color: ${primaryDeep};
      background: ${primarySoftBg};
      border: 0.5px solid ${borderMuted};
      padding: 1px 7px;
      border-radius: 999px;
    }
  </style>
</head>
<body>
  ${coverPageHTML}
  ${questionPagesHTML}
  ${omrPageHTML}
  ${answerKeyPageHTML}
</body>
</html>`;
}

// Backward-compatibility alias
export const generateQuizProPDFHTML = generateDisha2020PDFHTML;

/**
 * Interface for tracking PDF generation progress
 */
export interface PDFGenerationProgress {
  stage: "preparing" | "rendering" | "saving" | "done" | "error";
  percent: number;
  message: string;
}

interface DishaPdfNativePlugin {
  savePdf: (opts: {
    base64: string;
    filename: string;
    openAfterSave?: boolean;
  }) => Promise<{ saved: boolean; uri?: string; filename?: string; location?: string; opened?: boolean }>;
}

interface DishaPrintNativePlugin {
  print: (opts: { jobName: string }) => Promise<void>;
  printHtml: (opts: { html: string; jobName: string }) => Promise<void>;
}

function getPdfRenderScale(pageCount: number): number {
  if (pageCount > 40) return 1.25;
  if (pageCount > 15) return 1.5;
  return 2;
}

async function waitForFontsWithTimeout(doc: Document, timeoutMs: number = 1500): Promise<void> {
  if (!doc.fonts?.ready) return;
  let timerId: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      doc.fonts.ready.catch(() => undefined),
      new Promise<void>((resolve) => {
        timerId = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } finally {
    if (timerId !== undefined) clearTimeout(timerId);
  }
}

async function saveGeneratedPdf(pdf: jsPDF, cleanFilename: string): Promise<string | null> {
  let isNative = false;
  let registerNativePlugin: (<T>(name: string) => T) | null = null;

  try {
    const cap = await import("@capacitor/core");
    isNative = Boolean(cap.Capacitor?.isNativePlatform?.());
    if (isNative && typeof cap.registerPlugin === "function") {
      registerNativePlugin = cap.registerPlugin;
    }
  } catch {
    isNative = false;
  }

  if (isNative && registerNativePlugin) {
    const dataUri = pdf.output("datauristring");
    const commaIdx = dataUri.indexOf(",");
    const base64 = commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
    if (!base64) {
      throw new Error("Generated PDF data is empty.");
    }
    const dishaPdf = registerNativePlugin<DishaPdfNativePlugin>("DishaPdf");
    const result = await dishaPdf.savePdf({
      base64,
      filename: cleanFilename,
      openAfterSave: true,
    });
    if (!result?.saved) {
      throw new Error("Native PDF save did not complete.");
    }
    return result.location || `Downloads/DishaPYQ/${cleanFilename}`;
  }

  // Web / PWA download with delayed objectURL revocation for mobile browsers.
  const blob = pdf.output("blob");
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    pdf.save(cleanFilename);
    return cleanFilename;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = cleanFilename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    if (link.parentNode) link.parentNode.removeChild(link);
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }, 10000);
  }
  return cleanFilename;
}

/**
 * Opens Android's native offscreen print/Save-as-PDF dialog when running inside
 * Capacitor, falling back to hidden-iframe browser printing on web.
 */
export async function printHTMLViaNativeOrBrowser(
  htmlContent: string,
  jobName: string = "Disha_PYQ_Paper"
): Promise<boolean> {
  try {
    const cap = await import("@capacitor/core");
    if (cap.Capacitor?.isNativePlatform?.() && typeof cap.registerPlugin === "function") {
      const dishaPrint = cap.registerPlugin<DishaPrintNativePlugin>("DishaPrint");
      await dishaPrint.printHtml({ html: htmlContent, jobName });
      return true;
    }
  } catch (err) {
    console.warn("[PDF] Native printHtml unavailable, falling back to browser print:", err);
  }
  printQuestionBankHTML(htmlContent);
  return true;
}

/**
 * Directly generates and downloads a pristine PDF binary by capturing each .a4-page block cleanly.
 * Uses native MediaStore/FileProvider saving on Android Capacitor and Blob download on web.
 */
export async function generateAndDownloadPDF(
  htmlContent: string,
  filename: string,
  onProgress?: (progress: PDFGenerationProgress) => void
): Promise<boolean> {
  onProgress?.({
    stage: "preparing",
    percent: 10,
    message: "Preparing document...",
  });

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-9999px";
  iframe.style.top = "0";
  iframe.style.width = "794px";
  iframe.style.height = "1123px";
  iframe.style.border = "none";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) throw new Error("Frame document not accessible");

    doc.open();
    doc.write(htmlContent);
    doc.close();

    onProgress?.({
      stage: "preparing",
      percent: 25,
      message: "Loading typography...",
    });

    // Brief layout settle + bounded wait for external web fonts so offline users never hang.
    await new Promise((resolve) => setTimeout(resolve, 250));
    await waitForFontsWithTimeout(doc, 1500);

    const pageElements = Array.from(doc.querySelectorAll(".a4-page"));

    if (pageElements.length === 0) {
      throw new Error("No .a4-page blocks found in generated document.");
    }

    const renderScale = getPdfRenderScale(pageElements.length);
    const jpegQuality = pageElements.length > 40 ? 0.85 : 0.92;

    onProgress?.({
      stage: "rendering",
      percent: 40,
      message: `Rendering ${pageElements.length} A4 ${pageElements.length === 1 ? "page" : "pages"}...`,
    });

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    const pdfWidth = 210;
    const pdfHeight = 297;

    for (let i = 0; i < pageElements.length; i++) {
      const pageEl = pageElements[i] as HTMLElement;

      const canvas = await html2canvas(pageEl, {
        scale: renderScale,
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff",
        windowWidth: 794,
      });

      let imgData = "";
      try {
        imgData = canvas.toDataURL("image/jpeg", jpegQuality);
      } finally {
        // Release GPU/RAM backing store immediately to prevent WebView OOM on large PDFs.
        canvas.width = 0;
        canvas.height = 0;
      }

      if (i > 0) {
        pdf.addPage("a4", "portrait");
      }

      pdf.addImage(
        imgData,
        "JPEG",
        0,
        0,
        pdfWidth,
        pdfHeight,
        undefined,
        "FAST"
      );

      const percent = Math.min(92, 40 + Math.floor(((i + 1) / pageElements.length) * 52));
      onProgress?.({
        stage: "saving",
        percent,
        message: `Assembling page ${i + 1} of ${pageElements.length}...`,
      });

      // Yield between pages so progress updates paint and Android doesn't hit ANR.
      if (i + 1 < pageElements.length) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    const cleanFilename = filename.toLowerCase().endsWith(".pdf")
      ? filename
      : `${filename}.pdf`;

    onProgress?.({
      stage: "saving",
      percent: 96,
      message: "Saving PDF to device...",
    });

    const savedLocation = await saveGeneratedPdf(pdf, cleanFilename);

    onProgress?.({
      stage: "done",
      percent: 100,
      message: savedLocation
        ? `Saved: ${savedLocation}`
        : "PDF downloaded successfully!",
    });

    return true;
  } catch (error) {
    console.error("PDF generation error:", error);
    onProgress?.({
      stage: "error",
      percent: 100,
      message: "Could not save PDF. Try 'Print / Save PDF' instead.",
    });
    return false;
  } finally {
    try {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    } catch {}
  }
}

export function openQuestionBankInNewTab(htmlContent: string): void {
  const blob = new Blob([htmlContent], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank", "noopener,noreferrer");
  if (!win) {
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
    }, 1500);
  }
}

export function printQuestionBankHTML(htmlContent: string): void {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "none";
  iframe.style.zIndex = "-9999";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    openQuestionBankInNewTab(htmlContent);
    return;
  }

  doc.open();
  doc.write(htmlContent);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (e) {
      console.error("Print error, opening in new tab fallback:", e);
      openQuestionBankInNewTab(htmlContent);
    }
    setTimeout(() => {
      try {
        document.body.removeChild(iframe);
      } catch {}
    }, 4000);
  }, 400);
}

export async function exportQuestionsToPDF(config: {
  title: string;
  subtitle?: string;
  questions: Question[];
  includeExplanations?: boolean;
  filterType?: "all" | "wrong" | "bookmarked";
}): Promise<void> {
  const safeQuestions = (config.questions || []).filter(Boolean).map((q: any, idx: number) => ({
    ...q,
    id: q.id || `q_${idx + 1}`,
    text: q.text || q.question || `Question ${idx + 1}`,
    options: Array.isArray(q.options) && q.options.length > 0
      ? q.options
      : ["(A) Option 1", "(B) Option 2", "(C) Option 3", "(D) Option 4"],
    correctIndex: typeof q.correctIndex === "number" ? q.correctIndex : 0,
    explanation: q.explanation || "",
  }));

  const html = generateDisha2020PDFHTML(safeQuestions, {
    subjectTitle: config.title || "DishaPYQ Practice Paper",
    chapterTitle: config.subtitle || "",
    filterType: config.filterType || "all",
    format: config.includeExplanations ? "detailed_solutions" : "question_paper",
    layout: "single",
    fontSize: "normal",
    includeCoverPage: true,
    showPageNumbers: true,
    showHeaderFooter: true,
    includeTestInstructions: true,
    includeSubjectTopicNames: true,
    includeBlankAnswerSheet: false,
    customTitle: config.title,
  });

  await generateAndDownloadPDF(
    html,
    `DISHA_20_20_${(config.title || "Paper").replace(/[^a-zA-Z0-9_-]/g, "_")}_Paper.pdf`
  );
}

export function downloadQuestionBankHTML(htmlContent: string, filename: string): void {
  const blob = new Blob([htmlContent], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".html") ? filename : `${filename}.html`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 300);
}

function escapeHTML(str: string): string {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
