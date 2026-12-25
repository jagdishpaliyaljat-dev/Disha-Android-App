export interface StructuredQuestionItem {
  label: string;
  text: string;
}

export interface StructuredQuestionParts {
  isStructured: boolean;
  intro: string;
  items: StructuredQuestionItem[];
  outro: string;
}

const OUTRO_PATTERNS = [
  /(उपर्युक्त\s+(?:कथनों|कथन|में\s+से)[\s\S]*)$/i,
  /(उपरोक्त\s+(?:कथनों|कथन|में\s+से)[\s\S]*)$/i,
  /(नीचे\s+दिए\s+गए\s+कूट[\s\S]*)$/i,
  /(सही\s+कूट\s+(?:का\s+चयन|चुनिए)[\s\S]*)$/i,
  /(कूट\s+की\s+सहायता\s+से[\s\S]*)$/i,
  /(इनमें\s+से\s+कौन[\s\S]*)$/i,
  /(Which\s+of\s+the\s+(?:statements|above)[\s\S]*)$/i,
  /(Select\s+the\s+correct\s+answer[\s\S]*)$/i,
  /(Choose\s+the\s+correct[\s\S]*)$/i,
];

function extractOutro(text: string): { body: string; outro: string } {
  for (const pat of OUTRO_PATTERNS) {
    const m = text.match(pat);
    if (m && m.index && m.index > 3) {
      return {
        body: text.slice(0, m.index).trim(),
        outro: m[1].trim(),
      };
    }
  }
  return { body: text, outro: "" };
}

function formatSubItemsInline(text: string): string {
  // Put inline sub-markers like (a), (b), (c), (d) or A., B., C., D. or a., b., c., d. or 1., 2., 3., 4. on separate lines
  return text
    .replace(/([^\n])\s+(\([a-dA-D1-4]\)|[a-dA-D]\.|[1-4]\.)\s+/g, "$1\n$2 ")
    .trim();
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
    const parts = line.split(pairSep);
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

  // Fallback: interleaved or sequential lettered vs numbered items (e.g., A./B./C. mixed with 1./2./3.)
  const flatLines = formatSubItemsInline(normalized)
    .split(/\n+/)
    .map((l) => l.replace(/\s*(?:->|→|=>)\s*$/, "").trim())
    .filter(Boolean);

  const letterItems: string[] = [];
  const numberItems: string[] = [];
  let firstType: "letter" | "number" | null = null;

  for (const line of flatLines) {
    if (/^(?:\([a-dA-D]\)|[a-dA-D]\.)\s+/.test(line)) {
      if (!firstType) firstType = "letter";
      letterItems.push(line);
    } else if (/^(?:\([1-4]\)|[1-4]\.)\s+/.test(line)) {
      if (!firstType) firstType = "number";
      numberItems.push(line);
    }
  }

  if (letterItems.length >= 2 && numberItems.length >= 2) {
    return firstType === "number"
      ? { leftItems: numberItems, rightItems: letterItems }
      : { leftItems: letterItems, rightItems: numberItems };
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
  // Never split structured markers when the question contains a table or LaTeX environment block
  if (maskMathAndReturnIsTable(clean)) {
    return { isStructured: false, intro: clean, items: [], outro: "" };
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

  // 2. Check Match-the-Following: सूची-I ... सूची-II ... (or List-I ... List-II ...)
  // First extract any leading instruction sentence such as "सूची-I को सूची-II से सुमेलित कीजिए:"
  // so that "सूची-I को" is never mistaken for the List-I heading itself.
  const matchIntroRegex = /^([^\n]*?(?:सुमेलित\s+कीजिए|मिलाइए|match\s+(?:the\s+)?following|match\s+list)[^\n]*[:।.?]?\s*(?:\n|$))/i;
  const introMatch = clean.match(matchIntroRegex);
  const leadingIntro = introMatch ? introMatch[1].trim() : "";
  const bodyAfterIntro = introMatch ? clean.slice(introMatch[0].length).trim() : clean;

  const listHeading1 = /(?:^|\n|\s)((?:सूची|List)\s*[-–]?\s*(?:I|1)\b(?:\s*\([^)]+\))?\s*(?:[:–]|-(?!>))?)/i;
  const listHeading2 = /(?:^|\n|\s)((?:सूची|List)\s*[-–]?\s*(?:II|2)\b(?:\s*\([^)]+\))?\s*(?:[:–]|-(?!>))?)/i;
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

      const list1Text = [h1SubMatch ? `(${h1SubMatch[1]})` : "", formatSubItemsInline(resolvedList1)]
        .filter(Boolean)
        .join("\n");

      const list2Text = [h2SubMatch ? `(${h2SubMatch[1]})` : "", formatSubItemsInline(resolvedList2)]
        .filter(Boolean)
        .join("\n");

      const combinedIntro = [leadingIntro, preList1].filter(Boolean).join(" ").trim();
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
