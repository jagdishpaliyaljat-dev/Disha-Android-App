// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import {
  convertTwoColTableToMatchTable,
  embedStructuredTablesInText,
  isTableSameAsMatchTable,
  isTruncatedMatchQuestion,
  resolveMatchTable,
  serializeMatchTableToMarkdown,
} from "../tableUtils";
import { parseHtmlMCQs } from "../htmlMcqParser";
import { parseTextQuestions } from "../questionsParser";
import { parseRawMcqText } from "../questionParser";
import { formatStructuredQuestion } from "../questionFormatter";
import { parseExamQuestion } from "../pdfGenerator";
import { normalizeCachedQuestion } from "../questionBankCache";
import {
  buildStructuredDbFields,
  mapSupabaseQuestionRow,
} from "../supabaseSyncService";
import { normalizeQuestion } from "../../lib/mcqImport/normalize";
import { auditQuestionHealth } from "../../services/contentHealthAuditorService";

const SCREENSHOT_TRUNCATED_TEXT = `सूची-I को सूची -II से सुमेलित कीजिए और सही उत्तर का
चयन नीचे दिये गए कूट से कीजिये :
कूट :
A B C D`;

const SAMPLE_MATCH_TABLE = {
  leftTitle: "सूची-I (दुर्ग)",
  rightTitle: "सूची-II (निर्माता)",
  rows: [
    { left: "A. मेहरानगढ़", right: "i. राव जोधा" },
    { left: "B. जूनागढ़", right: "ii. रायसिंह" },
    { left: "C. सिवाना", right: "iii. वीर नारायण" },
    { left: "D. कुंभलगढ़", right: "iv. महाराणा कुंभा" },
  ],
};

describe("tableUtils Match-the-Following helpers", () => {
  it("flags the exact screenshot truncated question", () => {
    expect(
      isTruncatedMatchQuestion({
        text: SCREENSHOT_TRUNCATED_TEXT,
        options: ["iv i iii ii", "iv iii i ii", "iii i iv ii", "iii ii i iv"],
      })
    ).toBe(true);
  });

  it("does NOT flag questions with matchTable, matchData, pairData, or inline pipe table", () => {
    expect(
      isTruncatedMatchQuestion({
        text: SCREENSHOT_TRUNCATED_TEXT,
        matchTable: SAMPLE_MATCH_TABLE,
      })
    ).toBe(false);

    expect(
      isTruncatedMatchQuestion({
        text: SCREENSHOT_TRUNCATED_TEXT,
        matchData: {
          listI: ["A. मेहरानगढ़", "B. जूनागढ़"],
          listII: ["i. राव जोधा", "ii. रायसिंह"],
        },
      })
    ).toBe(false);

    const withMarkdown = embedStructuredTablesInText(
      { text: SCREENSHOT_TRUNCATED_TEXT, matchTable: SAMPLE_MATCH_TABLE },
      SCREENSHOT_TRUNCATED_TEXT
    );
    expect(withMarkdown).toContain("मेहरानगढ़");
    expect(withMarkdown).toContain("महाराणा कुंभा");
    expect(withMarkdown.indexOf("मेहरानगढ़")).toBeLessThan(withMarkdown.indexOf("कूट :"));
    expect(isTruncatedMatchQuestion({ text: withMarkdown })).toBe(false);
  });

  it("does NOT false-positive on negative 'सुमेलित नहीं है' pair questions", () => {
    expect(
      isTruncatedMatchQuestion({
        text: "निम्नलिखित में से कौन सा युग्म सही सुमेलित नहीं है?",
        options: ["A-1", "B-2", "C-3", "D-4"],
      })
    ).toBe(false);
  });

  it("resolves matchTable from matchTable, rowsJson, matchData, pairData, and 2-col table", () => {
    expect(resolveMatchTable({ matchTable: SAMPLE_MATCH_TABLE })?.rows).toHaveLength(4);

    expect(
      resolveMatchTable({
        matchTable: {
          leftTitle: "सूची-I",
          rightTitle: "सूची-II",
          rowsJson: JSON.stringify(SAMPLE_MATCH_TABLE.rows),
        },
      })?.rows
    ).toHaveLength(4);

    const fromMatchData = resolveMatchTable({
      matchData: { listI: ["A. x", "B. y"], listII: ["i. 1", "ii. 2"] },
    });
    expect(fromMatchData?.rows).toEqual([
      { left: "A. x", right: "i. 1" },
      { left: "B. y", right: "ii. 2" },
    ]);

    const fromTwoCol = convertTwoColTableToMatchTable(
      {
        headers: ["दुर्ग", "शासक"],
        rows: [
          ["A. मेहरानगढ़", "i. राव जोधा"],
          ["B. कुंभलगढ़", "ii. कुंभा"],
        ],
      },
      true
    );
    expect(fromTwoCol?.rows).toHaveLength(2);
    expect(isTableSameAsMatchTable(
      {
        headers: ["दुर्ग", "शासक"],
        rows: [
          ["A. मेहरानगढ़", "i. राव जोधा"],
          ["B. कुंभलगढ़", "ii. कुंभा"],
        ],
      },
      fromTwoCol
    )).toBe(true);
  });
});

describe("htmlMcqParser Match-the-Following extraction", () => {
  it("extracts matchTable from embedded <script> JSON and preserves code header table text", () => {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><script>
      const questions = [
        {
          "question": "सूची-I को सूची-II से सुमेलित कीजिये:<br><table><thead><tr><th>सूची-I</th><th>सूची-II</th></tr></thead><tbody><tr><td>A. मेहरानगढ़</td><td>i. राव जोधा</td></tr><tr><td>B. जूनागढ़</td><td>ii. रायसिंह</td></tr><tr><td>C. सिवाना</td><td>iii. वीर नारायण</td></tr><tr><td>D. कुंभलगढ़</td><td>iv. कुंभा</td></tr></tbody></table><table><tr><td>कूट:</td><td>A</td><td>B</td><td>C</td><td>D</td></tr></table>",
          "options": ["i ii iii iv", "iv iii ii i", "ii i iv iii", "iii iv i ii"],
          "answer": "1",
          "solution_text": "सभी सही हैं।"
        }
      ];
    </script></body></html>`;

    const result = parseHtmlMCQs(html);
    expect(result.questions).toHaveLength(1);
    const q = result.questions[0];
    expect(q.questionType).toBe("match_following");
    expect(q.matchTable?.rows).toHaveLength(4);
    expect(q.matchTable?.rows[0].left).toContain("मेहरानगढ़");
    expect(q.matchTable?.rows[3].right).toContain("कुंभा");
    expect(q.questionText).toContain("कूट:");
    expect(q.warnings.some((w) => w.includes("गायब"))).toBe(false);
  });

  it("extracts matchTable from .question-block HTML container and avoids duplicating table text", () => {
    const html = `<!DOCTYPE html><html><body>
      <div class="question-block">
        <h4>1. सूची-I को सूची-II से सुमेलित कीजिए:</h4>
        <table>
          <thead><tr><th>सूची-I</th><th>सूची-II</th></tr></thead>
          <tbody>
            <tr><td>A. जयपुर</td><td>i. आमेर</td></tr>
            <tr><td>B. जोधपुर</td><td>ii. मारवाड़</td></tr>
          </tbody>
        </table>
        <ol class="choices">
          <li>i ii</li>
          <li>ii i</li>
        </ol>
        <div class="ans">Answer: A</div>
      </div>
    </body></html>`;

    const result = parseHtmlMCQs(html);
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0].matchTable?.rows).toHaveLength(2);
    expect(result.questions[0].questionText).not.toContain("आमेर");
  });

  it("warns when HTML input has truncated सूची-I / सूची-II question without table", () => {
    const html = `<!DOCTYPE html><html><body>
      <div class="question-block">
        <h4>1. ${SCREENSHOT_TRUNCATED_TEXT.replace(/\n/g, "<br>")}</h4>
        <ol class="choices">
          <li>iv i iii ii</li>
          <li>iv iii i ii</li>
        </ol>
        <div class="ans">Answer: B</div>
      </div>
    </body></html>`;
    const result = parseHtmlMCQs(html);
    expect(result.questions[0].warnings.some((w) => w.includes("गायब"))).toBe(true);
  });
});

describe("questionParser / questionsParser / normalize.ts", () => {
  it("extracts pipe-table and tab-separated match tables in questionParser", () => {
    const raw = `Q1. सूची-I को सूची-II से सुमेलित कीजिए और सही उत्तर का चयन नीचे दिये गए कूट से कीजिये :
सूची-I | सूची-II
--- | ---
A. कालीबंगा | i. हनुमानगढ़
B. आहड़ | ii. उदयपुर
C. गणेश्वर | iii. सीकर
D. बैराठ | iv. जयपुर
कूट :
(A) i ii iii iv
(B) ii i iii iv
(C) iii ii i iv
(D) iv iii ii i
Answer: A`;
    const res = parseRawMcqText(raw, "ch1", "t1");
    expect(res.questions).toHaveLength(1);
    expect(res.questions[0].matchTable?.rows).toHaveLength(4);
    expect(res.questions[0].matchTable?.rows[0]).toEqual({
      left: "A. कालीबंगा",
      right: "i. हनुमानगढ़",
    });
  });

  it("emits canonical matchTable AND matchData from questionsParser", () => {
    const raw = `1. सूची-I को सूची-II से सुमेलित कीजिये:
सूची-I
A. कालीबंगा
B. आहड़
सूची-II
i. हनुमानगढ़
ii. उदयपुर
कूट :
A. i ii
B. ii i
C. i i
D. ii ii
उत्तर: A`;
    const drafts = parseTextQuestions(raw, "ch1", "t1");
    expect(drafts).toHaveLength(1);
    expect(drafts[0].matchTable?.rows.length).toBeGreaterThanOrEqual(2);
    expect(drafts[0].matchData?.listI.length).toBeGreaterThanOrEqual(2);
  });

  it("does not strip embedded table in normalize.ts if only 1 row parsed", () => {
    const norm = normalizeQuestion({
      question: "सूची-I को सूची-II से सुमेलित कीजिये\n| सूची-I | सूची-II |\n| A. एक | i. दो |",
      options: ["i", "ii"],
      answer: "A",
    });
    expect(norm.question).toContain("A. एक");
  });
});

describe("questionFormatter, cache, Supabase sync, and Health Auditor", () => {
  it("parses inline markdown fallback pipe table into side-by-side matchTable", () => {
    const md = serializeMatchTableToMarkdown(SAMPLE_MATCH_TABLE);
    const full = `सूची-I को सूची-II से सुमेलित कीजिए:\n\n${md}\n\nकूट :\nA B C D`;
    const parts = formatStructuredQuestion(full);
    expect(parts.isStructured).toBe(true);
    expect(parts.matchTable?.rows).toHaveLength(4);
    expect(parts.matchTable?.rows[1].left).toBe("B. जूनागढ़");
    expect(parts.outro).toContain("कूट");
  });

  it("preserves matchTable, matchData, and tableData through questionBankCache.normalizeCachedQuestion", () => {
    const cached = normalizeCachedQuestion({
      id: "usr-q-test-1",
      text: SCREENSHOT_TRUNCATED_TEXT,
      options: ["iv i iii ii", "iv iii i ii"],
      correctIndex: 1,
      matchTable: SAMPLE_MATCH_TABLE,
      matchData: { listI: ["A. मेहरानगढ़"], listII: ["i. राव जोधा"] },
      tableData: { headers: ["H1", "H2"], rows: [["1", "2"]] },
      questionType: "match_following",
      importantFact: "याद रखें",
    });
    expect(cached.matchTable?.rows).toHaveLength(4);
    expect(cached.matchData?.listI).toHaveLength(1);
    expect(cached.tableData?.rows).toHaveLength(1);
    expect(cached.questionType).toBe("match_following");
    expect(cached.importantFact).toBe("याद रखें");
  });

  it("round-trips structured fields through Supabase row builders and mappers", () => {
    const q: Parameters<typeof buildStructuredDbFields>[0] & { id: string; text: string; options: string[]; correctIndex: number; explanation: string } = {
      id: "usr-q-test-2",
      text: SCREENSHOT_TRUNCATED_TEXT,
      options: ["iv i iii ii", "iv iii i ii", "iii i iv ii", "iii ii i iv"],
      correctIndex: 1,
      matchTable: SAMPLE_MATCH_TABLE,
      explanation: "व्याख्या",
      importantFact: "तथ्य",
    };
    const dbFields = buildStructuredDbFields(q);
    expect(dbFields.match_table.rows).toHaveLength(4);
    expect(dbFields.question_type).toBe("match_following");
    expect(dbFields.important_fact).toBe("तथ्य");

    const restored = mapSupabaseQuestionRow({
      id: q.id,
      question: q.text,
      options: q.options,
      correct_answer: 1,
      explanation: q.explanation,
      ...dbFields,
    });
    expect(restored.matchTable?.rows).toHaveLength(4);
    expect(restored.matchData?.listI).toHaveLength(4);
    expect(restored.questionType).toBe("match_following");
    expect(restored.importantFact).toBe("तथ्य");
  });

  it("flags truncated match question as critical incomplete_match_table in Health Auditor", () => {
    const res = auditQuestionHealth({
      id: "usr-q-custom-topic-1797673404838-9y6fo-7c5ceef",
      topicId: "custom-topic",
      chapterId: "ch1",
      text: SCREENSHOT_TRUNCATED_TEXT,
      options: ["iv i iii ii", "iv iii i ii", "iii i iv ii", "iii ii i iv"],
      correctIndex: 1,
      explanation: "",
    });
    expect(res.issues.some((i) => i.type === "incomplete_match_table" && i.severity === "critical")).toBe(true);
  });

  it("parses standard Hindi कीजिए spelling with wrapped arrow match-the-following rows into side-by-side matchTable", () => {
    const raw = `सूची-I (वस्त्र वर्ग) को सूची-II (उदाहरण) से सुमेलित कीजिए:
सूची-I -> सूची-II
A. अंगरखी के विविध प्रकार ->
1. खेस, शाल, पामड़ी
B. शरद ऋतु में कंधों पर डाले जाने वाले वस्त्र ->
2. गाबा, गदर, मिरजाई, डोढी, कानो, डगला
C. साड़ियों के विविध प्राचीन नाम ->
3. जामादानी, किमखाब, टसर, बाफ्ता, गंगाजली
D. स्त्रियों के परिधानों के कपड़े ->
4. चोल, निचोल, पट, दुकूल, अंसुक, चीर-पटोरी`;

    const parts = formatStructuredQuestion(raw);
    expect(parts.isStructured).toBe(true);
    expect(parts.intro).toBe("सूची-I (वस्त्र वर्ग) को सूची-II (उदाहरण) से सुमेलित कीजिए:");
    expect(parts.matchTable).toBeDefined();
    expect(parts.matchTable?.leftTitle).toBe("सूची-I (वस्त्र वर्ग)");
    expect(parts.matchTable?.rightTitle).toBe("सूची-II (उदाहरण)");
    expect(parts.matchTable?.rows).toHaveLength(4);
    expect(parts.matchTable?.rows[0]).toEqual({
      left: "A. अंगरखी के विविध प्रकार",
      right: "1. खेस, शाल, पामड़ी",
    });
    expect(parts.matchTable?.rows[3]).toEqual({
      left: "D. स्त्रियों के परिधानों के कपड़े",
      right: "4. चोल, निचोल, पट, दुकूल, अंसुक, चीर-पटोरी",
    });

    // Also verify normalizeQuestion extracts matchTable at import time when arrows wrap across lines
    const norm = normalizeQuestion({
      question: raw,
      options: ["A-2, B-1, C-4, D-3", "A-1, B-2, C-3, D-4", "A-3, B-4, C-1, D-2", "A-4, B-3, C-2, D-1"],
      answer: "A",
    });
    expect(norm.matchTable?.rows).toHaveLength(4);
    expect(norm.matchTable?.rows[0]).toEqual({
      left: "A. अंगरखी के विविध प्रकार",
      right: "1. खेस, शाल, पामड़ी",
    });
    expect(norm.question).not.toContain("खेस, शाल, पामड़ी");
  });

  it("parses match-the-following arrow rows even without a repeated सूची-I -> सूची-II header line", () => {
    const raw = `सूची-I (वस्त्र वर्ग) को सूची-II (उदाहरण) से सुमेलित कीजिए:
A. अंगरखी के विविध प्रकार ->
1. खेस, शाल, पामड़ी
B. शरद ऋतु में कंधों पर डाले जाने वाले वस्त्र ->
2. गाबा, गदर, मिरजाई, डोढी, कानो, डगला`;

    const parts = formatStructuredQuestion(raw);
    expect(parts.matchTable?.leftTitle).toBe("सूची-I (वस्त्र वर्ग)");
    expect(parts.matchTable?.rightTitle).toBe("सूची-II (उदाहरण)");
    expect(parts.matchTable?.rows).toHaveLength(2);
  });

  it("does not turn prose connector 'को' into a broken सूची-I pill card even with unrecognized verb", () => {
    const raw = `सूची-I (वस्त्र वर्ग) को सूची-II (उदाहरण) से जोड़ें:
सूची-I -> सूची-II
A. क ->
1. ख
B. ग ->
2. घ`;
    const parts = formatStructuredQuestion(raw);
    const hasBrokenKoCard = parts.items.some((it) => it.label === "सूची-I" && it.text.includes("\nको"));
    expect(hasBrokenKoCard).toBe(false);
    expect(parts.matchTable?.rows).toEqual([
      { left: "A. क", right: "1. ख" },
      { left: "B. ग", right: "2. घ" },
    ]);
  });

  it("extracts outro containing standard Hindi दिए spelling", () => {
    const raw = `1. कथन एक
2. कथन दो
नीचे दिए गए कूट का प्रयोग कर सही उत्तर चुनिए:`;
    const parts = formatStructuredQuestion(raw);
    expect(parts.isStructured).toBe(true);
    expect(parts.outro).toContain("नीचे दिए गए कूट");
    expect(parts.items[1].text).toBe("कथन दो");
  });

  it("does not swallow next-line (a)/(i) markers as heading subtitles and preserves स्तंभ heading name", () => {
    const raw = `स्तंभ-I को स्तंभ-II से सुमेलित कीजिए:
स्तंभ-I
(a) कालीबंगा
(b) आहड़
स्तंभ-II
(i) हनुमानगढ़
(ii) उदयपुर`;
    const parts = formatStructuredQuestion(raw);
    expect(parts.matchTable?.leftTitle).toBe("स्तंभ-I");
    expect(parts.matchTable?.rightTitle).toBe("स्तंभ-II");
    expect(parts.matchTable?.rows).toEqual([
      { left: "(a) कालीबंगा", right: "(i) हनुमानगढ़" },
      { left: "(b) आहड़", right: "(ii) उदयपुर" },
    ]);
  });

  it("preserves secondary arrows inside chemistry equations in match rows", () => {
    const raw = `सूची-I को सूची-II से सुमेलित कीजिए:
A. संयोजन -> 2H2 + O2 -> 2H2O
B. वियोजन -> CaCO3 -> CaO + CO2`;
    const parts = formatStructuredQuestion(raw);
    expect(parts.matchTable?.rows).toEqual([
      { left: "A. संयोजन", right: "2H2 + O2 -> 2H2O" },
      { left: "B. वियोजन", right: "CaCO3 -> CaO + CO2" },
    ]);
  });

  it("extracts trailing Match List-I instruction when lists appear at the top", () => {
    const raw = `List-I
(i) Iron
(ii) Gold
List-II
(a) Au
(b) Fe
Match List-I with List-II and select the correct answer:`;
    const parts = formatStructuredQuestion(raw);
    expect(parts.matchTable?.rows).toEqual([
      { left: "(i) Iron", right: "(a) Au" },
      { left: "(ii) Gold", right: "(b) Fe" },
    ]);
    expect(parts.outro).toContain("Match List-I");
  });

  it("does not split normal prose containing डॉ. A. / प्रो. B. or अनुच्छेद 1. / भाग 2.", () => {
    const apj = "भारत के पूर्व राष्ट्रपति डॉ. A. पी. जे. अब्दुल कलाम और प्रो. B. आर. अम्बेडकर ने किस क्षेत्र में योगदान दिया?";
    expect(formatStructuredQuestion(apj).isStructured).toBe(false);
    const article = "संविधान के अनुच्छेद 1. के अनुसार भारत राज्यों का संघ है। भाग 2. नागरिकता से संबंधित है।";
    expect(formatStructuredQuestion(article).isStructured).toBe(false);
  });

  it("extracts assertion-reason outros for उपर्युक्त दोनों कथनों and नीचे दिए गए विकल्पों and supports bare (A)/(R)", () => {
    const ar = `नीचे दो कथन दिए गए हैं:
अभिकथन (A): लोहे में जंग लगना एक रासायनिक परिवर्तन है।
कारण (R): लोहा ऑक्सीजन और नमी से क्रिया करता है।
उपर्युक्त दोनों कथनों के संदर्भ में निम्नलिखित में से कौन-सा सही है?`;
    const p1 = formatStructuredQuestion(ar);
    expect(p1.items[1].text).toBe("लोहा ऑक्सीजन और नमी से क्रिया करता है।");
    expect(p1.outro).toContain("उपर्युक्त दोनों कथनों");

    const bare = `नीचे दो कथन दिए गए हैं:
(A) जयपुर को गुलाबी नगरी कहते हैं।
(R) इसे सवाई रामसिंह द्वितीय ने गेरुआ रंग से रंगवाया था।
नीचे दिए गए विकल्पों में से सही उत्तर चुनिए:`;
    const p2 = formatStructuredQuestion(bare);
    expect(p2.isStructured).toBe(true);
    expect(p2.items).toHaveLength(2);
    expect(p2.outro).toContain("नीचे दिए गए विकल्पों");
  });

  it("formats कथन-I/II, Roman I./II./III., (1)/(2)/(3), and Hindi (अ)/(ब)/(स) statement questions", () => {
    const kathan = `निम्नलिखित कथनों पर विचार कीजिए:
कथन-I: राजस्थान का क्षेत्रफल भारत का 10.41% है।
कथन-II: यह सबसे बड़ा राज्य है।
उपर्युक्त कथनों में से कौन-सा सही है?`;
    const pk = formatStructuredQuestion(kathan);
    expect(pk.isStructured).toBe(true);
    expect(pk.items.map((i) => i.label)).toEqual(["कथन-I", "कथन-II"]);

    const roman = `निम्नलिखित कथनों पर विचार कीजिए:
I. कालीबंगा हनुमानगढ़ में है।
II. इसकी खोज अमलानंद घोष ने की।`;
    expect(formatStructuredQuestion(roman).items.map((i) => i.label)).toEqual(["I.", "II."]);

    const paren = `निम्नलिखित को कालानुक्रम में व्यवस्थित कीजिए:
(1) हल्दीघाटी का युद्ध
(2) खानवा का युद्ध`;
    expect(formatStructuredQuestion(paren).items.map((i) => i.label)).toEqual(["(1)", "(2)"]);

    const hindi = `निम्नलिखित कथनों पर विचार कीजिए:
(अ) मेवाड़ की स्थापना बप्पा रावल ने की।
(ब) कुंभलगढ़ का निर्माण महाराणा कुंभा ने करवाया।`;
    expect(formatStructuredQuestion(hindi).items.map((i) => i.label)).toEqual(["(अ)", "(ब)"]);
  });

  it("parses wrapped arrow match rows cleanly in questionsParser, questionParser, and pdfGenerator without garbage", () => {
    const rawBlock = `1. सूची-I (वस्त्र वर्ग) को सूची-II (उदाहरण) से सुमेलित कीजिए:
सूची-I -> सूची-II
A. अंगरखी के विविध प्रकार ->
1. खेस, शाल, पामड़ी
B. शरद ऋतु में कंधों पर डाले जाने वाले वस्त्र ->
2. गाबा, गदर, मिरजाई
A. A-2, B-1
B. A-1, B-2
C. A-2, B-2
D. A-1, B-1
उत्तर: A`;
    const tp = parseTextQuestions(rawBlock, "ch1", "t1")[0];
    expect(tp.matchTable?.rows).toHaveLength(2);
    expect(tp.text).not.toContain("A. \nB.");

    const qp = parseRawMcqText(`Q1. सूची-I (वस्त्र वर्ग) को सूची-II (उदाहरण) से सुमेलित कीजिए:
सूची-I -> सूची-II
A. अंगरखी ->
1. खेस
B. साड़ी ->
2. टसर
(A) A-2, B-1
(B) A-1, B-2
(C) A-2, B-2
(D) A-1, B-1
Answer: A`, "ch1", "t1").questions[0];
    expect(qp.matchTable?.rows).toEqual([
      { left: "A. अंगरखी", right: "1. खेस" },
      { left: "B. साड़ी", right: "2. टसर" },
    ]);

    const pdf = parseExamQuestion(`सूची-I (वस्त्र वर्ग) को सूची-II (उदाहरण) से सुमेलित कीजिए:
सूची-I -> सूची-II
A. अंगरखी ->
1. खेस
B. साड़ी ->
2. टसर`);
    expect(pdf.matchPairs).toEqual([
      { left: "A. अंगरखी", right: "1. खेस" },
      { left: "B. साड़ी", right: "2. टसर" },
    ]);
    expect(pdf.statements).toHaveLength(0);
  });

  it("flags dangling arrow match questions as truncated and cleans secondary HTML code tables", () => {
    expect(
      isTruncatedMatchQuestion({
        text: "सूची-I को सूची-II से सुमेलित कीजिए:\nसूची-I -> सूची-II\nA. अंगरखी ->\nB. साड़ियाँ ->",
      })
    ).toBe(true);

    const normHtml = normalizeQuestion({
      question: "सूची-I को सूची-II से सुमेलित कीजिए:<table><tr><th>सूची-I</th><th>सूची-II</th></tr><tr><td>A. जल</td><td>1. H<sub>2</sub>O</td></tr><tr><td>B. नमक</td><td>2. NaCl</td></tr></table><table><tr><td>कूट:</td><td>A</td><td>B</td></tr></table>",
      options: ["1 2", "2 1", "1 1", "2 2"],
      answer: "A",
    });
    expect(normHtml.matchTable?.rows).toHaveLength(2);
    expect(normHtml.question).not.toContain("<table");
    expect(normHtml.question).toContain("कूट:");
  });

  it("keeps List-I (A-D) + List-II (1-4) as a single matchTable question in parseRawMcqText without splitting at '1.'", () => {
    const raw = `Q18. Match List-I with List-II:
List-I (Battles)
A. First Battle of Panipat
B. Battle of Khanwa
C. Battle of Chausa
D. Battle of Kannauj
List-II (Years)
1. 1526
2. 1527
3. 1539
4. 1540
Choose the correct code:
A. A-1, B-2, C-3, D-4
B. A-2, B-1, C-4, D-3
C. A-1, B-3, C-2, D-4
D. A-4, B-3, C-2, D-1
Answer: A`;
    const res = parseRawMcqText(raw, "ch1", "t1");
    expect(res.questions).toHaveLength(1);
    expect(res.questions[0].matchTable?.leftTitle).toBe("List-I (Battles)");
    expect(res.questions[0].matchTable?.rightTitle).toBe("List-II (Years)");
    expect(res.questions[0].matchTable?.rows).toHaveLength(4);
    expect(res.questions[0].options).toHaveLength(4);
    expect(res.questions[0].answer).toBe("A");
  });

  it("extracts vertical सूची-I / सूची-II items into matchTable instead of statements[] in parseRawMcqText", () => {
    const raw = `Q2. सूची-I को सूची-II से सुमेलित कीजिए:
सूची-I:
(a) SSS
(b) SAS
सूची-II:
(i) तीनों भुजाएँ
(ii) दो भुजाएँ और कोण
नीचे दिए गए विकल्पों में से सही उत्तर चुनें:
A (a)-(i), (b)-(ii)
B (a)-(ii), (b)-(i)
C (a)-(i), (b)-(i)
D (a)-(ii), (b)-(ii)
Answer: A`;
    const res = parseRawMcqText(raw, "ch1", "t1");
    expect(res.questions).toHaveLength(1);
    expect(res.questions[0].matchTable?.rows).toEqual([
      { left: "(a) SSS", right: "(i) तीनों भुजाएँ" },
      { left: "(b) SAS", right: "(ii) दो भुजाएँ और कोण" },
    ]);
    expect(res.questions[0].statements).toBeUndefined();
  });

  it("preserves passage questions without splitting inline (1)/(2), supports खण्ड-I/II headings, and formats Devanagari १./२.", () => {
    const passage = `गद्यांश: भारत एक विशाल देश है। (1) उत्तर में हिमालय है। (2) दक्षिण में हिंद महासागर है।
प्रश्न: भारत के दक्षिण में क्या है?`;
    const pp = formatStructuredQuestion(passage);
    expect(pp.items).toHaveLength(0);
    expect(pp.outro).toBe("प्रश्न: भारत के दक्षिण में क्या है?");

    const khand = `खण्ड-I को खण्ड-II से सुमेलित कीजिए:
खण्ड-I
A. जयपुर
B. जोधपुर
खण्ड-II
1. आमेर
2. मारवाड़`;
    const pk = formatStructuredQuestion(khand);
    expect(pk.matchTable?.leftTitle).toBe("खण्ड-I");
    expect(pk.matchTable?.rightTitle).toBe("खण्ड-II");

    const dev = `निम्नलिखित कथनों पर विचार कीजिए:
१. जयपुर राजस्थान की राजधानी है।
२. जोधपुर को सूर्य नगरी कहते हैं।`;
    expect(formatStructuredQuestion(dev).items.map((i) => i.label)).toEqual(["१.", "२."]);
  });
});

