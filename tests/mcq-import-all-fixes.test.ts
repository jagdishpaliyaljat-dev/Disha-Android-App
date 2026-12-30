// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { normalizeQuestion, cleanOptionText } from "../src/lib/mcqImport/normalize";
import { validateQuestion } from "../src/lib/mcqImport/validate";
import { generateQuestionHash } from "../src/lib/mcqImport/dedupe";
import { parseJSONWithLocation, undoImportBatch } from "../src/lib/mcqImport";
import { detectQuestionExams } from "../src/lib/mcqImport/examDetector";
import { parseHtmlMCQs } from "../src/utils/htmlMcqParser";

describe("MCQ Import Pipeline — All 12 Bug Fixes Regression Suite", () => {
  it("1. Preserves separately-provided statements, assertion/reason, and instruction (no examDetection overwrite)", () => {
    const ar = normalizeQuestion({
      question: "नीचे दो कथन दिए गए हैं:",
      assertion: "लोहा धातु है।",
      reason: "यह विद्युत का सुचालक है।",
      instruction: "उपर्युक्त दोनों कथनों के संदर्भ में सही उत्तर चुनिए।",
      options: ["दोनों सही", "दोनों गलत"],
      answer: "A",
    });
    expect(ar.question).toContain("लोहा धातु है।");
    expect(ar.question).toContain("यह विद्युत का सुचालक है।");
    expect(ar.question).toContain("उपर्युक्त दोनों कथनों के संदर्भ में सही उत्तर चुनिए।");

    const stmt = normalizeQuestion({
      question: "निम्नलिखित कथनों पर विचार कीजिए:",
      statements: ["1. पहला कथन।", "2. दूसरा कथन।"],
      instruction: "उपर्युक्त में से कौन-सा सही है?",
      options: ["केवल 1", "केवल 2", "दोनों", "कोई नहीं"],
      answer: "C",
    });
    expect(stmt.question).toContain("1. पहला कथन।");
    expect(stmt.question).toContain("2. दूसरा कथन।");
    expect(stmt.question).toContain("उपर्युक्त में से कौन-सा सही है?");

    const hindiStmt = normalizeQuestion({
      question: "निम्नलिखित कथनों पर विचार कीजिए:",
      statements: ["(अ) कथन एक", "(ब) कथन दो"],
      options: ["केवल अ", "केवल ब", "दोनों", "कोई नहीं"],
      answer: "C",
    });
    expect(hindiStmt.question).toContain("(अ) कथन एक");
    expect(hindiStmt.question).toContain("(ब) कथन दो");
  });

  it("2. Generates distinct hashes for math/chemistry expressions differing by operators, signs, or decimals", () => {
    const qPlus = normalizeQuestion({ question: "$x + 2 = 5$ का मान?", options: ["+3", "-3", "+7", "-7"], answer: "A" });
    const qMinus = normalizeQuestion({ question: "$x - 2 = 5$ का मान?", options: ["3", "-3", "7", "-7"], answer: "C" });
    expect(generateQuestionHash(qPlus)).not.toBe(generateQuestionHash(qMinus));

    const mAdd = normalizeQuestion({ question: "2 + 3 = ?", options: ["5", "6"], answer: "A" });
    const mMul = normalizeQuestion({ question: "2 * 3 = ?", options: ["5", "6"], answer: "B" });
    expect(generateQuestionHash(mAdd)).not.toBe(generateQuestionHash(mMul));

    const f1 = normalizeQuestion({ question: "1/2 का मान?", options: ["0.5", "2"], answer: "A" });
    const f2 = normalizeQuestion({ question: "12 का मान?", options: ["05", "2"], answer: "A" });
    expect(generateQuestionHash(f1)).not.toBe(generateQuestionHash(f2));

    // Prose punctuation/whitespace variations still match as duplicates
    const p1 = normalizeQuestion({ question: "राजस्थान की राजधानी क्या है?", options: ["जयपुर", "जोधपुर"], answer: "A" });
    const p2 = normalizeQuestion({ question: "  राजस्थान की राजधानी क्या है  ", options: ["जयपुर", "जोधपुर"], answer: "A" });
    expect(generateQuestionHash(p1)).toBe(generateQuestionHash(p2));
  });

  it("4. Strips duplicate embedded arrow match rows from stem even when raw.matchTable is already supplied", () => {
    const q = normalizeQuestion({
      question: "सूची-I को सूची-II से सुमेलित कीजिए:\nA. क -> 1. ख\nB. ग -> 2. घ",
      matchTable: {
        leftTitle: "सूची-I",
        rightTitle: "सूची-II",
        rows: [
          { left: "A. क", right: "1. ख" },
          { left: "B. ग", right: "2. घ" },
        ],
      },
      options: ["A-1, B-2", "A-2, B-1"],
      answer: "A",
    });
    expect(q.matchTable?.rows).toHaveLength(2);
    expect(q.question).not.toContain("A. क ->");
  });

  it("5. Preserves compound option references like 'A. और B दोनों' and 'क. तथा ख दोनों'", () => {
    expect(cleanOptionText("A. और B दोनों")).toBe("A. और B दोनों");
    expect(cleanOptionText("क. तथा ख दोनों")).toBe("क. तथा ख दोनों");
    expect(cleanOptionText("A. जयपुर")).toBe("जयपुर");
    expect(cleanOptionText("a) केवल")).toBe("केवल");
  });

  it("6. Maps boolean true/false answers for True/False (सत्य/असत्य) MCQs", () => {
    const qTrue = normalizeQuestion({ question: "सूर्य पूर्व में उगता है।", options: ["सत्य", "असत्य"], answer: true });
    expect(qTrue.correctIndex).toBe(0);
    expect(qTrue.answer).toBe("A");

    const qFalse = normalizeQuestion({ question: "पृथ्वी चपटी है।", options: ["सत्य", "असत्य"], answer: false });
    expect(qFalse.correctIndex).toBe(1);
    expect(qFalse.answer).toBe("B");
  });

  it("7. Does not flag balanced LaTeX when mixed with currency amounts like $100", () => {
    const curMath = normalizeQuestion({ question: "कीमत $100 है और $x + 1$ का मान?", options: ["1", "2"], answer: "A" });
    const res = validateQuestion(curMath, 1);
    expect(res.warnings.some((w) => w.includes("unbalanced LaTeX"))).toBe(false);
  });

  it("8. Recognizes कथन-I / (अ) / १. inside statement_based validation", () => {
    const kathan = normalizeQuestion({
      type: "statement_based",
      question: "कथन-I: राजस्थान सबसे बड़ा राज्य है।\nकथन-II: इसकी राजधानी जयपुर है।",
      options: ["दोनों सही", "दोनों गलत"],
      answer: "A",
    });
    expect(validateQuestion(kathan, 1).warnings.some((w) => w.includes("numbered statements"))).toBe(false);
  });

  it("9. Detects unparenthesized English and Hindi explanation answer conflicts", () => {
    const q = normalizeQuestion({
      question: "राजधानी?",
      options: ["जयपुर", "जोधपुर", "उदयपुर", "अजमेर"],
      answer: "B",
      explanation: "सही उत्तर: A है क्योंकि जयपुर राजधानी है।",
    });
    expect(q.ambiguousAnswerWarning).toContain("conflicts");

    const qHindi = normalizeQuestion({
      question: "राजधानी?",
      options: ["जयपुर", "जोधपुर", "उदयपुर", "अजमेर"],
      answer: "B",
      explanation: "सही उत्तर: क है।",
    });
    expect(qHindi.ambiguousAnswerWarning).toContain("conflicts");
  });

  it("10. Accepts numeric 1-5 answer strings when calling validateQuestion directly", () => {
    const res = validateQuestion(
      { question: "Q?", options: ["X", "Y"], answer: "1", correctIndex: -1, explanation: "", type: "single_correct" } as any,
      1
    );
    expect(res.isValid).toBe(true);
    expect(res.correctIndex).toBe(0);
  });

  it("11. Returns batch-not-found error from undoImportBatch when batchId is unknown", async () => {
    localStorage.setItem(
      "economic_survey_user_profile_v1",
      JSON.stringify({ role: "admin", email: "jagdishpaliyaljat2003@gmail.com" })
    );
    const res = await undoImportBatch("missing_batch_xyz");
    expect(res.success).toBe(false);
    expect(res.errorCode).toBe("batch-not-found");
  });

  it("12. Repairs single-backslash LaTeX commands like \\frac, \\sqrt, \\alpha, \\neq in JSON import", () => {
    const latexJson = `[{"question": "यदि \\frac{1}{2} + \\sqrt{4} + \\alpha \\neq 0 हो तो?", "options": ["2.5", "3.5"], "answer": "A"}]`;
    const parsed = parseJSONWithLocation(latexJson);
    expect(parsed.error).toBeUndefined();
    expect(parsed.data[0].question).toContain("\\frac{1}{2}");
    expect(parsed.data[0].question).toContain("\\sqrt{4}");
    expect(parsed.data[0].question).toContain("\\alpha");
    expect(parsed.data[0].question).toContain("\\neq");
  });

  it("13. Extracts matchTable from wrapped arrow rows inside HTML MCQ text without <table>", () => {
    const html = `<!DOCTYPE html><html><body>
      <div class="question-block">
        <h4>1. सूची-I (वस्त्र वर्ग) को सूची-II (उदाहरण) से सुमेलित कीजिए:<br>सूची-I -> सूची-II<br>A. अंगरखी -><br>1. खेस<br>B. साड़ी -><br>2. टसर</h4>
        <ol class="choices"><li>A-2, B-1</li><li>A-1, B-2</li></ol>
        <div class="ans">Answer: A</div>
      </div>
    </body></html>`;
    const res = parseHtmlMCQs(html);
    expect(res.questions[0].matchTable?.rows).toEqual([
      { left: "A. अंगरखी", right: "1. खेस" },
      { left: "B. साड़ी", right: "2. टसर" },
    ]);
    expect(res.questions[0].questionText).not.toContain("खेस");
  });

  it("14. Detects bracketed exam tag followed by shift/level suffix like '[REET 2022] (L2)'", () => {
    const det = detectQuestionExams({ text: "निम्न में से कौन सा सही है? [REET 2022] (L2)" });
    expect(det.isPYQ).toBe(true);
    expect(det.cleanText).toBe("निम्न में से कौन सा सही है?");
    expect(det.examHistory[0]).toMatchObject({ examName: "REET", year: 2022, shift: "L2" });
  });

  it("15. Decodes HTML entities inside JSON question strings", () => {
    const q = normalizeQuestion({ question: "A &lt; B &amp; C &gt; D &quot;ok&quot; &#39;x&#39;", options: ["1", "2"], answer: "A" });
    expect(q.question).toBe(`A < B & C > D "ok" 'x'`);
  });

  it("16. Detects English 'Ans: B' / 'Answer: B' explanation answer conflicts", () => {
    const q = normalizeQuestion({ question: "Q?", options: ["x", "y", "z", "w"], answer: "A", explanation: "Ans: B is correct." });
    expect(q.ambiguousAnswerWarning).toContain("conflicts");
  });
});
