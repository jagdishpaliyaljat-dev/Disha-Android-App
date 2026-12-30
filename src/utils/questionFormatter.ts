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
  /(उपर्युक्त\s+(?:दोनों\s+)?(?:कथनों|कथन|में\s+से)[\s\S]*)$/i,
  /(उपरोक्त\s+(?:दोनों\s+)?(?:कथनों|कथन|में\s+से)[\s\S]*)$/i,
  /(नीचे\s+दि(?:ये|ए)\s+गए\s+(?:कूट|विकल्पों|विकल्प)[\s\S]*)$/i,
  /(निम्नलिखित\s+में\s+से\s+(?:सही\s+(?:विकल्प|उत्तर|कथन|कूट)|कौन)[\s\S]*)$/i,
  /(सही\s+(?:कूट|विकल्प|उत्तर)\s+(?:का\s+चयन|चुनिए|चुनिये|चुनें)[\s\S]*)$/i,
  /(कूट\s+की\s+सहायता\s+से[\s\S]*)$/i,
  /((?:^|\n)\s*(?:सही\s+)?कूट\s*[:：\-–][\s\S]*)$/i,
  /(इनमें\s+से\s+कौन[\s\S]*)$/i,
  /(Match\s+(?:List|Column|the\s+following)[\s\S]*)$/i,
  /(सूची\s*[-–]?\s*(?:I|1)\s*को\s*सूची\s*[-–]?\s*(?:II|2)[\s\S]*)$/i,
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
    const cleanedLine = line.replace(/^\|+/, "").replace(/\|+$/, "");
    // Split ONLY on the first separator so secondary arrows inside chemistry equations stay intact
    const sepMatch = cleanedLine.match(pairSep);
    if (sepMatch && sepMatch.index !== undefined) {
      const left = cleanedLine.slice(0, sepMatch.index).trim();
      const right = cleanedLine.slice(sepMatch.index + sepMatch[0].length).trim();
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

  // 0. Passage / Comprehension questions (गद्यांश / पद्यांश / Passage):
  // Never split inline markers like (1) ... (2) inside the passage itself; separate trailing "प्रश्न:" if present.
  if (/^\s*(?:गद्यांश|पद्यांश|Passage)\s*[:\-–]/i.test(clean)) {
    const qLineMatch = clean.match(/\n\s*((?:प्रश्न|Question)\s*[:\-–][\s\S]*)$/i);
    if (qLineMatch && qLineMatch.index !== undefined) {
      return {
        isStructured: true,
        intro: clean.slice(0, qLineMatch.index).trim(),
        items: [],
        outro: qLineMatch[1].trim(),
      };
    }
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

  // 1A. Bare "(A) ... \n(R) ..." Assertion-Reason format
  const bareArMatch = clean.match(
    /^([\s\S]*?)(?:^|\n)\s*\(\s*A\s*\)\s*[:\-–]?\s+([\s\S]+?)\n\s*\(\s*R\s*\)\s*[:\-–]?\s+([\s\S]+)$/i
  );
  if (bareArMatch) {
    const intro = bareArMatch[1].trim();
    const aText = bareArMatch[2].trim();
    const { body: rText, outro } = extractOutro(bareArMatch[3].trim());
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
  const matchIntroRegex = /^([\s\S]{0,240}?(?:सुमेलित\s*(?:कीजि(?:ये|ए)|करें|करना)|मिलान\s*(?:कीजि(?:ये|ए)|करें)|मिला(?:इए|इये|एं)|match\s+(?:the\s+)?following|match\s+list)[^\n]*[:।.?]?\s*(?:\n(?![^\n]*(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–]?\s*(?:I|1)\b(?:\s*\([^)]+\))?\s*(?:[:–]|-(?!>)|\n|$))[^\n]*(?:कूट|कीजि(?:ये|ए)|चुनें|select)[^\n]*[:।.?]?\s*)?(?:\n|$))/i;
  const rawIntroMatch = clean.match(matchIntroRegex);
  // Ignore introMatch if it accidentally swallowed standalone List-I / List-II headings because "Match List-I..." sits at the bottom
  const introSwallowedLists = Boolean(
    rawIntroMatch &&
    /\n/.test(rawIntroMatch[1]) &&
    /^\s*(?:सूची|स्तम्भ|स्तंभ|खण्ड|List|Column)\s*[-–]?\s*(?:I|1)\b(?:\s*\([^)\n]+\))?\s*$/im.test(rawIntroMatch[1]) &&
    /^\s*(?:सूची|स्तम्भ|स्तंभ|खण्ड|List|Column)\s*[-–]?\s*(?:II|2)\b(?:\s*\([^)\n]+\))?\s*$/im.test(rawIntroMatch[1])
  );
  const introMatch = introSwallowedLists ? null : rawIntroMatch;
  const leadingIntro = introMatch ? introMatch[1].trim() : "";
  const bodyAfterIntro = introMatch ? clean.slice(introMatch[0].length).trim() : clean;

  // Use [ \t]* (not \s*) before optional parenthetical subtitle so "(a)" / "(i)" on the NEXT line is never swallowed as a subtitle!
  const listHeading1 = /(?:^|\n|\s)((?:सूची|स्तम्भ|स्तंभ|खण्ड|List|Column)\s*[-–]?\s*(?:I|1|[A])\b(?:[ \t]*\([^)\n]+\))?[ \t]*(?:[:–]|-(?!>))?)/i;
  const listHeading2 = /(?:^|\n|\s)((?:सूची|स्तम्भ|स्तंभ|खण्ड|List|Column)\s*[-–]?\s*(?:II|2|[B])\b(?:[ \t]*\([^)\n]+\))?[ \t]*(?:[:–]|-(?!>))?)/i;
  const normalizeHeadingBase = (raw: string, fallback: string) =>
    raw.replace(/\([^)\n]+\)/g, "").replace(/[:–\-\s]+$/g, "").trim().replace(/\s*[-–]\s*/g, "-") || fallback;

  const m1 = bodyAfterIntro.match(listHeading1);
  if (m1 && m1.index !== undefined) {
    const preList1 = bodyAfterIntro.slice(0, m1.index).trim();
    const afterList1Start = m1.index + m1[0].length;
    const remainderAfter1 = bodyAfterIntro.slice(afterList1Start);
    const m2 = remainderAfter1.match(listHeading2);
    if (m2 && m2.index !== undefined) {
      const list1ItemsRaw = remainderAfter1.slice(0, m2.index).trim();
      const list2ItemsAndOutro = remainderAfter1.slice(m2.index + m2[0].length).trim();

      // Guard against matching an intro prose sentence like "सूची-I (वस्त्र वर्ग) को सूची-II (उदाहरण) से सुमेलित कीजिए"
      const isProseConnector = /^(?:को|का|की|के|से|एवं|और|तथा|with|to|and)$/i.test(list1ItemsRaw);
      const isProseAfterList2 = /^(?:से|को|का|के)\s*(?:सुमेलित|मिलान|मिला)/i.test(list2ItemsAndOutro);

      if (!isProseConnector && !isProseAfterList2) {
        const baseLeftTitle = normalizeHeadingBase(m1[1], "सूची-I");
        const baseRightTitle = normalizeHeadingBase(m2[1], "सूची-II");

        // Extract optional parenthetical subtitle like "(समाचार पत्र)" from the heading token (or fallback to leadingIntro)
        const h1SubMatch =
          m1[1].match(/\(([^)\n]+)\)/) ||
          leadingIntro.match(/(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–]?\s*(?:I|1|A)\b[ \t]*\(([^)\n]+)\)/i);
        const h2SubMatch =
          m2[1].match(/\(([^)\n]+)\)/) ||
          leadingIntro.match(/(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–]?\s*(?:II|2|B)\b[ \t]*\(([^)\n]+)\)/i);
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

        const leftTitle = h1SubMatch ? `${baseLeftTitle} (${h1SubMatch[1].trim()})` : baseLeftTitle;
        const rightTitle = h2SubMatch ? `${baseRightTitle} (${h2SubMatch[1].trim()})` : baseRightTitle;

        const list1Arr = splitListLines(resolvedList1);
        const list2Arr = splitListLines(resolvedList2);

        const list1Text = [h1SubMatch ? `(${h1SubMatch[1].trim()})` : "", formatSubItemsInline(resolvedList1)]
          .filter(Boolean)
          .join("\n");

        const list2Text = [h2SubMatch ? `(${h2SubMatch[1].trim()})` : "", formatSubItemsInline(resolvedList2)]
          .filter(Boolean)
          .join("\n");

        const combinedIntro = [leadingIntro, preList1].filter(Boolean).join("\n").trim();
        if (list1Arr.length >= 2 && list2Arr.length >= 2) {
          const maxLen = Math.max(list1Arr.length, list2Arr.length);
          return {
            isStructured: true,
            intro: combinedIntro,
            items: [
              { label: baseLeftTitle, text: list1Text },
              { label: baseRightTitle, text: list2Text },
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
              { label: baseLeftTitle, text: list1Text },
              { label: baseRightTitle, text: list2Text },
            ],
            outro,
          };
        }
      } else {
        // Matched inside a prose line (e.g. "सूची-I (...) को सूची-II (...) से जोड़ें:")
        const newlineAfterProse = bodyAfterIntro.indexOf("\n");
        if (newlineAfterProse !== -1) {
          const proseIntro = [leadingIntro, bodyAfterIntro.slice(0, newlineAfterProse).trim()].filter(Boolean).join("\n").trim();
          const restRaw = bodyAfterIntro.slice(newlineAfterProse + 1).trim();
          const restWithoutHeader = restRaw.replace(/^(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–]?\s*(?:I|1|A)\b[^\n]*(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–]?\s*(?:II|2|B)\b[^\n]*(?:\n|$)/i, "").trim();
          const { body: restBody, outro } = extractOutro(restWithoutHeader);
          const paired = splitPairedListColumns(restBody);
          if (paired) {
            const h1SubMatch = proseIntro.match(/(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–]?\s*(?:I|1|A)\b[ \t]*\(([^)\n]+)\)/i);
            const h2SubMatch = proseIntro.match(/(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–]?\s*(?:II|2|B)\b[ \t]*\(([^)\n]+)\)/i);
            const leftTitle = h1SubMatch ? `सूची-I (${h1SubMatch[1].trim()})` : "सूची-I";
            const rightTitle = h2SubMatch ? `सूची-II (${h2SubMatch[1].trim()})` : "सूची-II";
            const maxLen = Math.max(paired.leftItems.length, paired.rightItems.length);
            return {
              isStructured: true,
              intro: proseIntro,
              items: [
                {
                  label: "सूची-I",
                  text: [h1SubMatch ? `(${h1SubMatch[1].trim()})` : "", paired.leftItems.join("\n")].filter(Boolean).join("\n"),
                },
                {
                  label: "सूची-II",
                  text: [h2SubMatch ? `(${h2SubMatch[1].trim()})` : "", paired.rightItems.join("\n")].filter(Boolean).join("\n"),
                },
              ],
              outro,
              matchTable: {
                leftTitle,
                rightTitle,
                rows: Array.from({ length: maxLen }, (_, idx) => ({
                  left: paired.leftItems[idx] || "",
                  right: paired.rightItems[idx] || "",
                })),
              },
            };
          }
        }
        return { isStructured: false, intro: clean, items: [], outro: "" };
      }
    }
  } else if (leadingIntro && bodyAfterIntro) {
    // Handle Match-the-Following questions whose paired rows immediately follow the intro without a repeated heading line
    const { body: introFreeBody, outro } = extractOutro(bodyAfterIntro);
    const paired = splitPairedListColumns(introFreeBody);
    if (paired) {
      const h1SubMatch = leadingIntro.match(/(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–]?\s*(?:I|1|A)\b[ \t]*\(([^)\n]+)\)/i);
      const h2SubMatch = leadingIntro.match(/(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–]?\s*(?:II|2|B)\b[ \t]*\(([^)\n]+)\)/i);
      const leftTitle = h1SubMatch ? `सूची-I (${h1SubMatch[1].trim()})` : "सूची-I";
      const rightTitle = h2SubMatch ? `सूची-II (${h2SubMatch[1].trim()})` : "सूची-II";
      const maxLen = Math.max(paired.leftItems.length, paired.rightItems.length);
      return {
        isStructured: true,
        intro: leadingIntro,
        items: [
          {
            label: "सूची-I",
            text: [h1SubMatch ? `(${h1SubMatch[1].trim()})` : "", paired.leftItems.join("\n")].filter(Boolean).join("\n"),
          },
          {
            label: "सूची-II",
            text: [h2SubMatch ? `(${h2SubMatch[1].trim()})` : "", paired.rightItems.join("\n")].filter(Boolean).join("\n"),
          },
        ],
        outro,
        matchTable: {
          leftTitle,
          rightTitle,
          rows: Array.from({ length: maxLen }, (_, idx) => ({
            left: paired.leftItems[idx] || "",
            right: paired.rightItems[idx] || "",
          })),
        },
      };
    }
  }

  // 2B. Check IAS/RAS style labelled statements: "कथन-I: ... कथन-II: ..." or "Statement-I: ... Statement-II: ..."
  const kathanRegex = /(?:^|\n)\s*((?:कथन|Statement)\s*[-–]?\s*(?:I{1,3}|IV|V|[1-5])\s*[:\-–])\s+/gi;
  const kathanMarkers: { label: string; index: number; endIndex: number }[] = [];
  let match: RegExpExecArray | null;
  while ((match = kathanRegex.exec(clean)) !== null) {
    kathanMarkers.push({
      label: match[1].replace(/[:\-–]\s*$/, "").trim(),
      index: match.index + (match[0].startsWith("\n") ? 1 : 0),
      endIndex: match.index + match[0].length,
    });
  }
  if (kathanMarkers.length >= 2) {
    const intro = clean.slice(0, kathanMarkers[0].index).trim();
    const items: StructuredQuestionItem[] = kathanMarkers.map((mk, i) => ({
      label: mk.label,
      text: clean.slice(mk.endIndex, i + 1 < kathanMarkers.length ? kathanMarkers[i + 1].index : clean.length).trim(),
    }));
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

  const maskedClean = maskMathSpans(clean);
  const isInlineProsePrefix = (idx: number): boolean => {
    if (idx <= 0) return false;
    const beforeLine = clean.slice(Math.max(0, clean.lastIndexOf("\n", idx - 1) + 1), idx).trimEnd();
    if (!beforeLine) return false;
    // Skip inline noun/honorific prefixes like "डॉ. A.", "प्रो. B.", "अनुच्छेद 1.", "भाग 2."
    return /(?:डॉ\.?|प्रो\.?|श्री\.?|पं\.?|डॉक्टर|प्रोफेसर|अनुच्छेद|भाग|धारा|अध्याय|नियम|उपनियम|विटामिन|ग्रुप|वर्ग|टाइप|Section|Article|Part|Vitamin|Dr\.?|Prof\.?|Mr\.?|Mrs\.?)$/i.test(beforeLine);
  };

  // 3. Check inline numbered statements: "1. ... 2. ... 3. ..." OR "(1) ... (2) ... (3) ..."
  const markerRegex = /(?:^|\s)([1-9]\.|\([1-9]\))\s+/g;
  const markers: { label: string; index: number; endIndex: number }[] = [];

  while ((match = markerRegex.exec(maskedClean)) !== null) {
    const num = parseInt(match[1].replace(/[().]/g, ""), 10);
    const startIdx = match.index + (match[0].startsWith(" ") || match[0].startsWith("\n") ? 1 : 0);
    const isLineStart = startIdx === 0 || clean[startIdx - 1] === "\n";
    if (!isLineStart && isInlineProsePrefix(startIdx)) continue;
    const expectedStyle = markers.length > 0 ? markers[0].label.startsWith("(") : null;
    const curStyle = match[1].startsWith("(");
    if (markers.length === 0 && num === 1) {
      markers.push({
        label: match[1],
        index: startIdx,
        endIndex: match.index + match[0].length,
      });
    } else if (markers.length > 0 && num === markers.length + 1 && curStyle === expectedStyle) {
      markers.push({
        label: match[1],
        index: startIdx,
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

  // 3B. Check Roman numeral statements at line starts: "I. ... II. ... III. ..."
  const romanSeq = ["I", "II", "III", "IV", "V", "VI"];
  const romanRegex = /(?:^|\n)\s*((?:I|II|III|IV|V|VI)[.)])\s+/g;
  const romanMarkers: { label: string; index: number; endIndex: number }[] = [];
  while ((match = romanRegex.exec(maskedClean)) !== null) {
    const core = match[1].replace(/[.)]/g, "");
    if (romanMarkers.length < romanSeq.length && core === romanSeq[romanMarkers.length]) {
      romanMarkers.push({
        label: match[1],
        index: match.index + (match[0].startsWith("\n") ? 1 : 0),
        endIndex: match.index + match[0].length,
      });
    }
  }
  if (romanMarkers.length >= 2) {
    const intro = clean.slice(0, romanMarkers[0].index).trim();
    const items: StructuredQuestionItem[] = romanMarkers.map((mk, i) => ({
      label: mk.label,
      text: clean.slice(mk.endIndex, i + 1 < romanMarkers.length ? romanMarkers[i + 1].index : clean.length).trim(),
    }));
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

  // 3C. Check Hindi Devanagari statement markers: "(अ) (ब) (स) (द)", "(क) (ख) (ग) (घ)", or "१. २. ३. ४." / "(१) (२)"
  const hindiSets = [
    ["अ", "ब", "स", "द"],
    ["क", "ख", "ग", "घ"],
    ["१", "२", "३", "४", "५", "६"],
  ];
  for (const hSet of hindiSets) {
    const hRegex = new RegExp(`(?:^|\\n)\\s*(\\((?:${hSet.join("|")})\\)|(?:${hSet.join("|")})[.)])\\s+`, "g");
    const hMarkers: { label: string; index: number; endIndex: number }[] = [];
    while ((match = hRegex.exec(maskedClean)) !== null) {
      const core = match[1].replace(/[().]/g, "");
      if (hMarkers.length < hSet.length && core === hSet[hMarkers.length]) {
        hMarkers.push({
          label: match[1],
          index: match.index + (match[0].startsWith("\n") ? 1 : 0),
          endIndex: match.index + match[0].length,
        });
      }
    }
    if (hMarkers.length >= 2) {
      const intro = clean.slice(0, hMarkers[0].index).trim();
      const items: StructuredQuestionItem[] = hMarkers.map((mk, i) => ({
        label: mk.label,
        text: clean.slice(mk.endIndex, i + 1 < hMarkers.length ? hMarkers[i + 1].index : clean.length).trim(),
      }));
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
  }

  // 4. Check inline lettered pairs: "(a) ... (b) ... (c) ... (d) ..." or "A. ... B. ... C. ..."
  const letterRegex = /(?:^|\s)(\([a-d]\)|[A-D]\.)\s+/g;
  const letterMarkers: { label: string; index: number; endIndex: number }[] = [];
  const expectedLower = ["(a)", "(b)", "(c)", "(d)"];
  const expectedUpper = ["A.", "B.", "C.", "D."];

  while ((match = letterRegex.exec(maskedClean)) !== null) {
    const tok = match[1];
    const startIdx = match.index + (match[0].startsWith(" ") || match[0].startsWith("\n") ? 1 : 0);
    const isLineStart = startIdx === 0 || clean[startIdx - 1] === "\n";
    if (!isLineStart && isInlineProsePrefix(startIdx)) continue;
    const nextIdx = letterMarkers.length;
    if (nextIdx < 4 && (tok === expectedLower[nextIdx] || tok === expectedUpper[nextIdx])) {
      letterMarkers.push({
        label: tok,
        index: startIdx,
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
