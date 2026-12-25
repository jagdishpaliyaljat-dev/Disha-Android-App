import { isLikelyPipeTableLine, isPipeTableSeparatorLine, splitPipeTableRow } from "./tableUtils";

export interface StructuredQuestionItem {
  label: string;
  text: string;
}

export interface StructuredQuestionParts {
  isStructured: boolean;
  intro: string;
  items: StructuredQuestionItem[];
  outro: string;
  matchTable?: {
    leftTitle: string;
    rightTitle: string;
    rows: { left: string; right: string }[];
  };
}

const OUTRO_PATTERNS = [
  /(उपर्युक्त\s+(?:कथनों|कथन|में\s+से)[\s\S]*)$/i,
  /(उपरोक्त\s+(?:कथनों|कथन|में\s+से)[\s\S]*)$/i,
  /(नीचे\s+दिय[ेए]\s+गए\s+कूट[\s\S]*)$/i,
  /(सही\s+कूट\s+(?:का\s+चयन|चुनिए|चुनिये)[\s\S]*)$/i,
  /(कूट\s+की\s+सहायता\s+से[\s\S]*)$/i,
  /((?:^|\n)\s*(?:सही\s+)?कूट\s*[:：\-–][\s\S]*)$/i,
  /(इनमें\s+से\s+कौन[\s\S]*)$/i,
  /(Which\s+of\s+the\s+(?:statements|above)[\s\S]*)$/i,
  /(Select\s+the\s+correct\s+answer[\s\S]*)$/i,
  /(Choose\s+the\s+correct[\s\S]*)$/i,
];

function extractOutro(text: string): { body: string; outro: string } {
  for (const pat of OUTRO_PATTERNS) {
    const m = text.match(pat);
    if (m && m.index !== undefined && m.index > 3) {
      return {
        body: text.slice(0, m.index).trim(),
        outro: m[1].trim(),
      };
    }
  }
  return { body: text, outro: "" };
}

function formatSubItemsInline(text: string): string {
  // Put inline sub-markers like (a)-(e), A.-E., 1.-5., (i)-(v), i.-v. on separate lines
  return text
    .replace(
      /([^\n])\s+(\((?:[a-eA-E1-5]|i{1,3}|iv|v|I{1,3}|IV|V)\)|(?:[a-eA-E1-5]|i{1,3}|iv|v|I{1,3}|IV|V)\.)\s+/g,
      "$1\n$2 "
    )
    .trim();
}

function splitListLines(raw: string): string[] {
  return formatSubItemsInline(raw)
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
}

function splitPairedListColumns(rawBody: string): { leftItems: string[]; rightItems: string[] } | null {
  // Join lines where an arrow separator sits at the end of the line (e.g., "A. मेला ->\n1. स्थान")
  const normalized = rawBody.replace(/(->|→|=>)\s*\n+\s*/g, "$1 ").trim();
  const lines = normalized
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const pairSep = /\s*(?:->|→|=>|\||\t)\s*/;
  const leftItems: string[] = [];
  const rightItems: string[] = [];

  for (const line of lines) {
    if (/^\|?[\s\-:|]+\|?$/.test(line)) continue;
    const parts = line.replace(/^\|+/, "").replace(/\|+$/, "").split(pairSep);
    if (parts.length >= 2) {
      const left = parts[0].trim();
      const right = parts.slice(1).join(" ").trim();
      if (left && right) {
        leftItems.push(left);
        rightItems.push(right);
      }
    }
  }

  if (leftItems.length >= 2 && rightItems.length >= 2) {
    return { leftItems, rightItems };
  }

  // Fallback: interleaved or sequential lettered vs numbered/roman items
  const flatLines = formatSubItemsInline(normalized)
    .split(/\n+/)
    .map((l) => l.replace(/\s*(?:->|→|=>)\s*$/, "").trim())
    .filter(Boolean);

  const letterItems: string[] = [];
  const otherItems: string[] = [];
  let firstType: "letter" | "other" | null = null;

  for (const line of flatLines) {
    if (/^(?:\([a-eA-E]\)|[a-eA-E]\.)\s+/.test(line)) {
      if (!firstType) firstType = "letter";
      letterItems.push(line);
    } else if (/^(?:\((?:[1-5]|i{1,3}|iv|v|I{1,3}|IV|V)\)|(?:[1-5]|i{1,3}|iv|v|I{1,3}|IV|V)\.)\s+/.test(line)) {
      if (!firstType) firstType = "other";
      otherItems.push(line);
    }
  }

  if (letterItems.length >= 2 && otherItems.length >= 2) {
    return firstType === "other"
      ? { leftItems: otherItems, rightItems: letterItems }
      : { leftItems: letterItems, rightItems: otherItems };
  }

  return null;
}

function maskMathAndReturnIsTable(text: string): boolean {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const pipeLines = lines.filter((l) => l.includes("|"));
  if (pipeLines.length >= 2 && lines.some((l) => /^\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(l))) {
    return true;
  }
  if (/\\begin\{(?:tabular|array|matrix|pmatrix|bmatrix|vmatrix|cases|aligned)\}/i.test(text)) {
    return true;
  }
  return false;
}

function maskMathSpans(text: string): string {
  return text.replace(
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$[^$\n]+?(?<!\\)\$)/g,
    (m) => "X".repeat(m.length)
  );
}

/**
 * Splits inline multi-statement, assertion-reason, or match-the-following RPSC questions
 * into readable Intro + Numbered/Labeled Items + Closing Question.
 */
export function formatStructuredQuestion(rawText: string): StructuredQuestionParts {
  const clean = (rawText || "").trim();
  if (!clean) {
    return { isStructured: false, intro: "", items: [], outro: "" };
  }
  // 1. Check Assertion (A) + Reason (R)
  const arMatch = clean.match(
    /^([\s\S]*?)((?:अभिकथन|कथन|Assertion)\s*\(?\s*A\s*\)?\s*[:\-–]\s*[\s\S]*?)((?:कारण|Reason)\s*\(?\s*R\s*\)?\s*[:\-–]\s*[\s\S]*)$/i
  );
  if (arMatch) {
    const intro = arMatch[1].trim();
    const assertionRaw = arMatch[2].trim();
    const { body: reasonRaw, outro } = extractOutro(arMatch[3].trim());

    const aText = assertionRaw.replace(/^(?:अभिकथन|कथन|Assertion)\s*\(?\s*A\s*\)?\s*[:\-–]\s*/i, "").trim();
    const rText = reasonRaw.replace(/^(?:कारण|Reason)\s*\(?\s*R\s*\)?\s*[:\-–]\s*/i, "").trim();

    if (aText && rText) {
      return {
        isStructured: true,
        intro,
        items: [
          { label: "कथन (A)", text: aText },
          { label: "कारण (R)", text: rText },
        ],
        outro,
      };
    }
  }

  // 1B. Check inline 2-column Match-the-Following Markdown pipe table inside text (e.g. from lossless fallback!)
  const allLines = clean.split(/\r?\n/);
  const pipeIndices = allLines
    .map((l, i) => ({ l: l.trim(), i }))
    .filter(({ l }) => isLikelyPipeTableLine(l) && !isPipeTableSeparatorLine(l));
  if (pipeIndices.length >= 2) {
    const firstPipeIdx = pipeIndices[0].i;
    const lastPipeIdx = allLines.reduce((acc, l, idx) => (isLikelyPipeTableLine(l) ? idx : acc), firstPipeIdx);
    const allParsedRows = pipeIndices.map(({ l }) => splitPipeTableRow(l)).filter((cells) => cells.length >= 2);
    const maxCols = allParsedRows.length > 0 ? Math.max(...allParsedRows.map((c) => c.length)) : 0;

    if (maxCols === 2 && allParsedRows.length >= 2 && /सूची|स्तम्भ|स्तंभ|सुमेलित|List|Column|Match/i.test(clean)) {
      const firstRowIsHeader =
        /सूची|स्तम्भ|स्तंभ|List|Column/i.test(allParsedRows[0][0]) ||
        /सूची|स्तम्भ|स्तंभ|List|Column/i.test(allParsedRows[0][1]) ||
        !/^(?:\(?[a-eA-E1-5iIvV]+\)?[.)\-–])\s/.test(allParsedRows[0][0]);
      const leftTitle = firstRowIsHeader ? allParsedRows[0][0] || "सूची-I" : "सूची-I";
      const rightTitle = firstRowIsHeader ? allParsedRows[0][1] || "सूची-II" : "सूची-II";
      const dataRows = (firstRowIsHeader ? allParsedRows.slice(1) : allParsedRows).map((r) => ({
        left: r[0] || "",
        right: r[1] || "",
      }));
      if (dataRows.length >= 2) {
        const intro = allLines.slice(0, firstPipeIdx).join("\n").trim();
        const outro = allLines.slice(lastPipeIdx + 1).join("\n").trim();
        return {
          isStructured: true,
          intro,
          items: [
            { label: leftTitle, text: dataRows.map((r) => r.left).join("\n") },
            { label: rightTitle, text: dataRows.map((r) => r.right).join("\n") },
          ],
          outro,
          matchTable: { leftTitle, rightTitle, rows: dataRows },
        };
      }
    }
  }

  // Never split structured markers when the question contains a data table (3+ cols or generic pipe table) or LaTeX environment block
  if (maskMathAndReturnIsTable(clean)) {
    return { isStructured: false, intro: clean, items: [], outro: "" };
  }

  // 2. Check Match-the-Following: सूची-I ... सूची-II ... (or List-I / स्तम्भ-I / Column-I)
  // Extract leading (potentially 2-line) instruction sentence such as
  // "सूची-I को सूची-II से सुमेलित कीजिए और सही उत्तर का\nचयन नीचे दिये गए कूट से कीजिये :"
  const matchIntroRegex = /^([\s\S]{0,180}?(?:सुमेलित\s+कीजिय[ेए]|मिलाइए|match\s+(?:the\s+)?following|match\s+list)[^\n]*[:।.?]?\s*(?:\n(?![^\n]*(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–]?\s*(?:I|1)\b(?:\s*\([^)]+\))?\s*(?:[:–]|-(?!>)|\n|$))[^\n]*(?:कूट|कीजिय[ेए]|चुनें|select)[^\n]*[:।.?]?\s*)?(?:\n|$))/i;
  const introMatch = clean.match(matchIntroRegex);
  const leadingIntro = introMatch ? introMatch[1].trim() : "";
  const bodyAfterIntro = introMatch ? clean.slice(introMatch[0].length).trim() : clean;

  const listHeading1 = /(?:^|\n|\s)((?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–]?\s*(?:I|1)\b(?:\s*\([^)]+\))?\s*(?:[:–]|-(?!>))?)/i;
  const listHeading2 = /(?:^|\n|\s)((?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–]?\s*(?:II|2)\b(?:\s*\([^)]+\))?\s*(?:[:–]|-(?!>))?)/i;
  const m1 = bodyAfterIntro.match(listHeading1);
  if (m1 && m1.index !== undefined) {
    const preList1 = bodyAfterIntro.slice(0, m1.index).trim();
    const afterList1Start = m1.index + m1[0].length;
    const remainderAfter1 = bodyAfterIntro.slice(afterList1Start);
    const m2 = remainderAfter1.match(listHeading2);
    if (m2 && m2.index !== undefined) {
      const list1ItemsRaw = remainderAfter1.slice(0, m2.index).trim();
      const list2ItemsAndOutro = remainderAfter1.slice(m2.index + m2[0].length).trim();

      // Extract optional parenthetical subtitle like "(समाचार पत्र)" from the heading token
      const h1SubMatch = m1[1].match(/\(([^)]+)\)/);
      const h2SubMatch = m2[1].match(/\(([^)]+)\)/);
      const { body: list2Body, outro } = extractOutro(list2ItemsAndOutro);

      const list1HasContent = /[a-zA-Z0-9\u0900-\u097F]/.test(list1ItemsRaw);
      let resolvedList1 = list1ItemsRaw;
      let resolvedList2 = list2Body;

      if (!list1HasContent && list2Body) {
        const paired = splitPairedListColumns(list2Body);
        if (paired) {
          resolvedList1 = paired.leftItems.join("\n");
          resolvedList2 = paired.rightItems.join("\n");
        }
      }

      const leftTitle = h1SubMatch ? `सूची-I (${h1SubMatch[1]})` : "सूची-I";
      const rightTitle = h2SubMatch ? `सूची-II (${h2SubMatch[1]})` : "सूची-II";

      const list1Arr = splitListLines(resolvedList1);
      const list2Arr = splitListLines(resolvedList2);

      const list1Text = [h1SubMatch ? `(${h1SubMatch[1]})` : "", formatSubItemsInline(resolvedList1)]
        .filter(Boolean)
        .join("\n");

      const list2Text = [h2SubMatch ? `(${h2SubMatch[1]})` : "", formatSubItemsInline(resolvedList2)]
        .filter(Boolean)
        .join("\n");

      const combinedIntro = [leadingIntro, preList1].filter(Boolean).join("\n").trim();
      if (list1Arr.length >= 2 && list2Arr.length >= 2) {
        const maxLen = Math.max(list1Arr.length, list2Arr.length);
        return {
          isStructured: true,
          intro: combinedIntro,
          items: [
            { label: "सूची-I", text: list1Text },
            { label: "सूची-II", text: list2Text },
          ],
          outro,
          matchTable: {
            leftTitle,
            rightTitle,
            rows: Array.from({ length: maxLen }, (_, idx) => ({
              left: list1Arr[idx] || "",
              right: list2Arr[idx] || "",
            })),
          },
        };
      }
      if (resolvedList1 && resolvedList2 && /[a-zA-Z0-9\u0900-\u097F]/.test(resolvedList1)) {
        return {
          isStructured: true,
          intro: combinedIntro,
          items: [
            { label: "सूची-I", text: list1Text },
            { label: "सूची-II", text: list2Text },
          ],
          outro,
        };
      }
    }
  }

  // 3. Check inline numbered statements: "1. ... 2. ... 3. ..."
  const maskedClean = maskMathSpans(clean);
  const markerRegex = /(?:^|\s)([1-9]\.)\s+/g;
  const markers: { label: string; index: number; endIndex: number }[] = [];
  let match: RegExpExecArray | null;

  while ((match = markerRegex.exec(maskedClean)) !== null) {
    const num = parseInt(match[1], 10);
    if (markers.length === 0 && num === 1) {
      markers.push({
        label: match[1],
        index: match.index + (match[0].startsWith(" ") || match[0].startsWith("\n") ? 1 : 0),
        endIndex: match.index + match[0].length,
      });
    } else if (markers.length > 0 && num === markers.length + 1) {
      markers.push({
        label: match[1],
        index: match.index + (match[0].startsWith(" ") || match[0].startsWith("\n") ? 1 : 0),
        endIndex: match.index + match[0].length,
      });
    }
  }

  if (markers.length >= 2) {
    const intro = clean.slice(0, markers[0].index).trim();
    const items: StructuredQuestionItem[] = [];

    for (let i = 0; i < markers.length; i++) {
      const start = markers[i].endIndex;
      const end = i + 1 < markers.length ? markers[i + 1].index : clean.length;
      items.push({ label: markers[i].label, text: clean.slice(start, end).trim() });
    }

    const lastIdx = items.length - 1;
    const { body, outro } = extractOutro(items[lastIdx].text);
    items[lastIdx].text = body;

    return {
      isStructured: true,
      intro,
      items: items.filter((it) => it.text.length > 0),
      outro,
    };
  }

  // 4. Check inline lettered pairs: "(a) ... (b) ... (c) ... (d) ..." or "A. ... B. ... C. ..."
  const letterRegex = /(?:^|\s)(\([a-d]\)|[A-D]\.)\s+/g;
  const letterMarkers: { label: string; index: number; endIndex: number }[] = [];
  const expectedLower = ["(a)", "(b)", "(c)", "(d)"];
  const expectedUpper = ["A.", "B.", "C.", "D."];

  while ((match = letterRegex.exec(maskedClean)) !== null) {
    const tok = match[1];
    const nextIdx = letterMarkers.length;
    if (nextIdx < 4 && (tok === expectedLower[nextIdx] || tok === expectedUpper[nextIdx])) {
      letterMarkers.push({
        label: tok,
        index: match.index + (match[0].startsWith(" ") || match[0].startsWith("\n") ? 1 : 0),
        endIndex: match.index + match[0].length,
      });
    }
  }

  if (letterMarkers.length >= 2) {
    const intro = clean.slice(0, letterMarkers[0].index).trim();
    const items: StructuredQuestionItem[] = [];

    for (let i = 0; i < letterMarkers.length; i++) {
      const start = letterMarkers[i].endIndex;
      const end = i + 1 < letterMarkers.length ? letterMarkers[i + 1].index : clean.length;
      items.push({ label: letterMarkers[i].label, text: clean.slice(start, end).trim() });
    }

    const lastIdx = items.length - 1;
    const { body, outro } = extractOutro(items[lastIdx].text);
    items[lastIdx].text = body;

    return {
      isStructured: true,
      intro,
      items: items.filter((it) => it.text.length > 0),
      outro,
    };
  }

  return { isStructured: false, intro: clean, items: [], outro: "" };
}
