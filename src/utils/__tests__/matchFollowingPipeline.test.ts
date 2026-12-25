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
});
