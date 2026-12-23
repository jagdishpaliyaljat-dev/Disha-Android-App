import { formatMathAndChemistryLatex } from "./questionsParser";

export interface FormattedQuestionResult {
  questionType?: string;
  text: string;
  statements?: string[];
  assertion?: string;
  reason?: string;
  listI?: string[];
  listII?: string[];
  matchTable?: { leftTitle?: string; rightTitle?: string; rows: { left: string; right: string }[] };
  table?: { caption?: string; headers: string[]; rows: string[][] };
  passage?: string;
  sequenceItems?: string[];
  options: string[];
  correctIndex: number;
  explanation: string;
  importantFact?: string;
}

/**
 * Sends question text through the active AI gateway (`ai-gateway`) to parse and normalize
 * single or multiple batch MCQs into structured format, falling back to local parser on failure.
 */
export async function formatBatchQuestionsWithAI(rawText: string): Promise<FormattedQuestionResult[]> {
  if (!rawText || !rawText.trim()) {
    throw new Error("Please enter or paste question text to format.");
  }

  try {
    const { getActiveAICredentials } = await import("./aiTutorService");
    const creds = getActiveAICredentials();
    if (creds.configured && creds.apiKey) {
      const { executeAICompletion } = await import("./aiProviderService");
      const prompt = `You are an expert exam question parser for competitive examinations (RPSC, RSMSSB, Disha PYQ).
Convert the following text into standard structured MCQ JSON format.
Identify question type accurately: "single_correct", "statement_based", "assertion_reason", "match_following", "table_based", "math".
Return a valid JSON array only:
[
  {
    "type": "single_correct",
    "text": "Clean question text in Hindi/English without question numbers",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correctIndex": 0,
    "explanation": "Detailed explanation"
  }
]
Text to parse:
${rawText}`;
      const aiResponse = await executeAICompletion({
        prompt,
        provider: creds.provider,
        apiKey: creds.apiKey,
        model: creds.model || (creds.provider === "gemini" ? "gemini-flash-lite-latest" : undefined),
        jsonMode: true,
        queryType: "ai_import",
      });

      const jsonMatch = aiResponse.match(/\[\s*\{[\s\S]*\}\s*\]/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((item: any) => ({
            questionType: item.type || item.questionType || "single_correct",
            type: item.type || item.questionType || "single_correct",
            text: formatMathAndChemistryLatex(item.text || item.question || ""),
            options: Array.isArray(item.options)
              ? item.options.filter((o: any) => String(o ?? "").trim() !== "").map((o: any) => formatMathAndChemistryLatex(String(o)))
              : [],
            correctIndex: typeof item.correctIndex === "number" ? item.correctIndex : 0,
            explanation: formatMathAndChemistryLatex(item.explanation || ""),
            importantFact: item.importantFact ? formatMathAndChemistryLatex(item.importantFact) : "",
            statements: item.statements,
            assertion: item.assertion ? formatMathAndChemistryLatex(item.assertion) : undefined,
            reason: item.reason ? formatMathAndChemistryLatex(item.reason) : undefined,
            matchTable: item.matchTable,
            table: item.table || item.tableData,
          }));
        }
      }
    }
  } catch (directAiErr) {
    console.warn("AI question formatting notice, falling back to local parser:", directAiErr);
  }

  return [formatQuestionClientLocally(rawText)];
}

/**
 * Sends messy, unstructured question text to the server-side AI endpoint
 * to automatically reorganize it into standard MCQ format (single item).
 */
export async function formatQuestionWithAI(rawText: string): Promise<FormattedQuestionResult & { options: [string, string, string, string] }> {
  const batch = await formatBatchQuestionsWithAI(rawText);
  const first = batch[0] || formatQuestionClientLocally(rawText);
  return {
    ...first,
    options: [
      first.options[0] || "",
      first.options[1] || "",
      first.options[2] || "",
      first.options[3] || "",
    ],
    correctIndex: first.correctIndex >= 0 ? first.correctIndex : 0,
  };
}

/**
 * Smart local fallback formatter in case server connection is unavailable.
 * Never fabricates missing options or missing answers.
 */
function formatQuestionClientLocally(rawText: string): FormattedQuestionResult {
  const cleaned = rawText.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'");
  const lines = cleaned.split("\n").map(l => l.trim()).filter(Boolean);

  let qText = "";
  const opts: string[] = [];
  let answerIdx = -1;
  let explanation = "";

  const optLines: { idx: number; text: string; letter: string }[] = [];
  let ansLine = "";
  let expLine = "";

  let assertion: string | undefined = undefined;
  let reason: string | undefined = undefined;

  lines.forEach((line, index) => {
    if (/^(?:(?:Correct\s*)?Answer|Right\s*Option|उत्तर(?:माला|म्)?|Ans(?:wer)?|Key|wer)[\:\-\=\)]?/i.test(line)) {
      ansLine = line;
    } else if (/^(?:Explanation|Exp|Solution|व्याख्या|स्पष्टीकरण)[\:\-\=\)]?/i.test(line)) {
      expLine = line;
    } else {
      const assertMatch = line.match(/^(?:(?:Q\d+[\.\:\-\s]*)?अभिकथन|Assertion|कथन\s*\(A\)|Assertion\s*\(A\)|अभिकथन\s*\(A\)|\(A\)[\:\-])[\:\-\s]*(.*)$/i);
      if (assertMatch) {
        assertion = assertMatch[1].trim();
        return;
      }

      const reasonMatch = line.match(/^(?:Reason|कारण|Reason\s*\(R\)|कारण\s*\(R\)|\(R\)[\:\-])[\:\-\s]*(.*)$/i);
      if (reasonMatch) {
        reason = reasonMatch[1].trim();
        return;
      }

      const optMatch = line.match(/^(?:(?:\(|\[)?(?:Option\s+|Opt\s+|विकल्प\s+)([A-Ea-e])[\.\)\]\:\-]?\s+|(?:\(|\[)([A-Ea-e])(?:\)|\])\s+|([A-Ea-e])[\.\)\:\-]\s+)(.*)$/i);
      if (optMatch && !/^(?:अभिकथन|Assertion|कथन)\s*\(?A\)?/i.test(line)) {
        const letter = (optMatch[1] || optMatch[2] || optMatch[3]).toUpperCase();
        optLines.push({ idx: index, text: optMatch[4], letter });
      }
    }
  });

  if (ansLine) {
    const cleanLetter = ansLine.replace(/^(?:(?:Correct\s*)?Answer|Right\s*Option|उत्तर(?:माला|म्)?|Ans(?:wer)?|Key|wer)[\:\-\=\s\)]*/gi, "").trim();
    const leadMatch = cleanLetter.match(/^\(?([A-Eकखगघङ1-5])(?:\)|\.|:|-|\s|$)/i);
    const token = leadMatch ? leadMatch[1].toUpperCase() : "";
    if (token === "A" || token === "क" || token === "1") answerIdx = 0;
    else if (token === "B" || token === "ख" || token === "2") answerIdx = 1;
    else if (token === "C" || token === "ग" || token === "3") answerIdx = 2;
    else if (token === "D" || token === "घ" || token === "4") answerIdx = 3;
    else if (token === "E" || token === "ङ" || token === "5") answerIdx = 4;
  }

  if (expLine) {
    explanation = expLine.replace(/^(?:Explanation|Exp|Solution|व्याख्या|स्पष्टीकरण)[\:\-\=\)]?\s*/i, "");
  }

  if (optLines.length > 0) {
    qText = lines.slice(0, optLines[0].idx).filter(l => !/^(?:Ans|Answer|Explanation|व्याख्या)/i.test(l)).join("\n");
  } else {
    qText = rawText;
  }

  optLines.forEach(o => opts.push(formatMathAndChemistryLatex(o.text)));

  return {
    text: formatMathAndChemistryLatex(qText.trim() || rawText.trim()),
    options: opts,
    correctIndex: answerIdx,
    explanation: formatMathAndChemistryLatex(explanation.trim()),
    importantFact: "",
    assertion: assertion ? formatMathAndChemistryLatex(assertion) : undefined,
    reason: reason ? formatMathAndChemistryLatex(reason) : undefined
  };
}

