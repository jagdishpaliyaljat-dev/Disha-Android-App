// @vitest-environment jsdom
import React from "react";
import { beforeAll, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { RichText, preloadKaTeX } from "../src/components/RichText";
import { QuestionTable } from "../src/components/QuestionTable";
import { AIMessageRenderer } from "../src/components/AIMessageRenderer";
import { formatMathAndChemistryLatex } from "../src/utils/questionsParser";
import { parseRawMcqText, extractDataTable, extractMatchTable } from "../src/utils/questionParser";
import { formatStructuredQuestion } from "../src/utils/questionFormatter";
import { normalizeQuestion } from "../src/lib/mcqImport/normalize";
import { validateQuestion } from "../src/lib/mcqImport/validate";
import { parseHtmlMCQs } from "../src/utils/htmlMcqParser";
import { parseLatexTabular, stripHtmlPreservingMath, prepareMathForKaTeX, splitPipeTableRow } from "../src/utils/tableUtils";

describe("Maths Import & Rendering — Complete Regression Suite", () => {
  beforeAll(async () => {
    await preloadKaTeX();
  });

  describe("1. RichText KaTeX + DOMPurify rendering", () => {
    it("preserves MathML <semantics> and <annotation> instead of leaking raw LaTeX text", () => {
      const html = renderToStaticMarkup(<RichText text="Solve $x^2 + \frac{3}{4} = 1$" enablePronunciation={false} />);
      expect(html).toContain("katex");
      expect(html).toContain("<semantics>");
      expect(html).toContain("<annotation");
      expect(html).toContain("<mfrac>");
      expect(html).toContain("<msup>");
    });

    it("renders complex powers, signed exponents, nth roots, and percentages cleanly", () => {
      const html = renderToStaticMarkup(
        <RichText text="$x^{12} + y^{2n+1} + z^{1/2} + 10^{-3} + \sqrt[3]{27} + 25%$" enablePronunciation={false} />
      );
      expect(html).toContain("katex");
      expect(html).toContain("25%");
      expect(html).not.toContain("katex-error");
    });

    it("renders bare LaTeX tabular and matrix environments without delimiters", () => {
      const tabular = "\\begin{tabular}{|c|c|}\n\\hline x & x^2 \\\\\n\\hline 2 & 4 \\\\\n3 & 9 \\\\\n\\hline\n\\end{tabular}";
      const html = renderToStaticMarkup(<RichText text={tabular} enablePronunciation={false} />);
      expect(html).toContain("<table");
      expect(html).toContain("<th");
      expect(html).toContain("9");

      const matrix = "\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}";
      const matHtml = renderToStaticMarkup(<RichText text={matrix} enablePronunciation={false} />);
      expect(matHtml).toContain("katex");
      expect(matHtml).toContain("mtable");
    });

    it("renders HTML <sup> and <sub> tags as real elements without raw tags", () => {
      const html = renderToStaticMarkup(<RichText text="x<sup>2</sup> + H<sub>2</sub>O" enablePronunciation={false} />);
      expect(html).toContain("<sup");
      expect(html).toContain("<sub");
      expect(html).not.toContain("&lt;sup&gt;");
      expect(html).not.toContain("&lt;sub&gt;");
    });

    it("does NOT treat currency dollar amounts as LaTeX math", () => {
      const html = renderToStaticMarkup(
        <RichText text="एक वस्तु का मूल्य $10 और दूसरी का $20 है।" enablePronunciation={false} />
      );
      expect(html).not.toContain("katex-html");
      expect(html).toContain("$10");
      expect(html).toContain("$20");
    });

    it("renders inline Markdown pipe tables in explanations with math cells", () => {
      const md = "तालिका:\n| x | $f(x)$ |\n|---|---|\n| 2 | $2^2 = 4$ |\n| 3 | $3^2 = 9$ |";
      const html = renderToStaticMarkup(<RichText text={md} enablePronunciation={false} />);
      expect(html).toContain("<table");
      expect(html).toContain("katex");
      expect(html).toContain("9");
    });
  });

  describe("2. formatMathAndChemistryLatex regressions", () => {
    it("formats powers, signed exponents, parenthesized exponents, and nested fractions cleanly", () => {
      expect(formatMathAndChemistryLatex("x^2 + 2x + 1 = 0")).toBe("x² + 2x + 1 = 0");
      expect(formatMathAndChemistryLatex("10^-3 + 5^+2")).toBe("10⁻³ + 5⁺²");
      expect(formatMathAndChemistryLatex("x^(2) + y^(-1)")).toBe("x² + y⁻¹");
      expect(formatMathAndChemistryLatex("z^{1/2} + a^{2b}")).toBe("$z^{1/2}$ + $a^{2b}$");
      expect(formatMathAndChemistryLatex("\\frac{a+b}{\\frac{c}{d}}")).toBe("(a+b)/((c)/(d))");
      expect(formatMathAndChemistryLatex("\\sqrt[3]{27}")).toBe("³√(27)");
    });

    it("preserves bare LaTeX environments and non-math C++ / A+ text", () => {
      const env = "\\begin{array}{|c|c|} \\hline x & y \\\\ \\hline 1 & 2 \\\\ \\hline \\end{array}";
      expect(formatMathAndChemistryLatex(env)).toBe(env);
      expect(formatMathAndChemistryLatex("C++ and A+ grade")).toBe("C++ and A+ grade");
    });
  });

  describe("3. Table extraction & normalization regressions", () => {
    it("extracts 3-column Markdown pipe table into tableData instead of truncating to 2-col matchTable", () => {
      const raw = `Q1. निम्नलिखित तालिका से औसत ज्ञात कीजिए:
| कक्षा | छात्र | औसत अंक |
|---|---|---|
| 9 | 20 | 70 |
| 10 | 30 | 80 |
(A) 72
(B) 75
(C) 76
(D) 78
Answer: C`;
      const parsed = parseRawMcqText(raw);
      expect(parsed.questions).toHaveLength(1);
      const q = parsed.questions[0];
      expect(q.type).toBe("table_based");
      expect(q.matchTable).toBeUndefined();
      expect(q.tableData).toEqual({
        headers: ["कक्षा", "छात्र", "औसत अंक"],
        rows: [
          ["9", "20", "70"],
          ["10", "30", "80"],
        ],
      });
      expect(q.text).not.toContain("| कक्षा |");
    });

    it("strips extracted Markdown/HTML/LaTeX tables from normalized question stem (no double rendering)", () => {
      const mdNorm = normalizeQuestion({
        question: "निम्न तालिका देखें:\n| विषय | अंक | प्रतिशत |\n|---|---|---|\n| गणित | 80 | 80% |\n| विज्ञान | 90 | 90% |\nऔसत क्या है?",
        options: ["80%", "85%", "90%", "75%"],
        answer: "B",
      });
      expect(mdNorm.table?.headers).toEqual(["विषय", "अंक", "प्रतिशत"]);
      expect(mdNorm.question).not.toContain("| विषय |");
      expect(mdNorm.question).toContain("औसत क्या है?");

      const htmlNorm = normalizeQuestion({
        question: "निम्न सारणी से x² का मान:\n<table><tr><th>x</th><th>x<sup>2</sup></th></tr><tr><td>2</td><td>4</td></tr><tr><td>3</td><td>9</td></tr></table>",
        options: ["4", "9", "16", "25"],
        answer: "B",
      });
      expect(htmlNorm.table?.headers).toEqual(["x", "x²"]);
      expect(htmlNorm.question).not.toContain("<table");

      const texNorm = normalizeQuestion({
        question: "मान ज्ञात कीजिए:\n\\begin{tabular}{|c|c|}\n\\hline x & x^2 \\\\\n\\hline 2 & 4 \\\\\n3 & 9 \\\\\n\\hline\n\\end{tabular}",
        options: ["4", "9", "13", "16"],
        answer: "C",
      });
      expect(texNorm.table?.headers).toEqual(["x", "x^2"]);
      expect(texNorm.table?.rows).toEqual([
        ["2", "4"],
        ["3", "9"],
      ]);
      expect(texNorm.question).not.toContain("\\begin{tabular}");
    });

    it("preserves math pipes inside $...$ cells and avoids misclassifying numeric ranges", () => {
      expect(splitPipeTableRow("| $x$ | $|x - 2|$ | $x^2$ |")).toEqual(["$x$", "$|x - 2|$", "$x^2$"]);
      const parsed = parseRawMcqText(`Q1. अंतराल चुनिए:\nA. 1-5\nB. 6-10\nC. 11-15\nD. 16-20\nAnswer: A`);
      expect(parsed.questions[0].type).toBe("single_correct");
    });

    it("preserves multiplication * inside math options", () => {
      const parsed = parseRawMcqText(`Q1. सही व्यंजक:\nA. 2 * x\nB. 3 * 10^8\nC. a * b\nD. x + y\nAnswer: B`);
      expect(parsed.questions[0].options[0]).toBe("2 * x");
      expect(parsed.questions[0].options[2]).toBe("a * b");
    });

    it("keeps currency questions out of math type & unbalanced $ warning", () => {
      const n = normalizeQuestion({
        question: "यदि एक वस्तु का मूल्य $10 और दूसरी का $20 है, तो कुल मूल्य?",
        options: ["$30", "$40", "$25", "$15"],
        answer: "A",
      });
      const v = validateQuestion(n, 1);
      expect(n.type).toBe("single_correct");
      expect(v.warnings.some((w) => w.includes("unbalanced LaTeX"))).toBe(false);
    });

    it("preserves <sup>/<sub> and MathML annotations inside htmlMcqParser", () => {
      const html = `
        <div class="question">
          <div class="question-text">मान ज्ञात कीजिए: x<sup>2</sup> + 10<sup>-3</sup>
            <table><thead><tr><th>x</th><th>x<sup>2</sup></th></tr></thead><tbody><tr><td>2</td><td>4</td></tr><tr><td>3</td><td>9</td></tr></tbody></table>
          </div>
          <ul class="options">
            <li>A. x<sup>2</sup></li>
            <li>B. x<sup>1/2</sup></li>
            <li>C. H<sub>2</sub>O</li>
            <li>D. <math><semantics><msup><mi>a</mi><mn>2</mn></msup><annotation encoding="application/x-tex">a^2</annotation></semantics></math></li>
          </ul>
          <div class="answer">Answer: A</div>
        </div>
      `;
      const res = parseHtmlMCQs(html);
      expect(res.questions.length).toBeGreaterThanOrEqual(1);
      const q = res.questions[0];
      expect(q.questionText).toContain("x²");
      expect(q.questionText).toContain("10⁻³");
      expect(q.table?.headers).toEqual(["x", "x²"]);
      expect(q.table?.rows).toEqual([
        ["2", "4"],
        ["3", "9"],
      ]);
      expect(q.options[1]).toContain("$^{1/2}$");
      expect(q.options[2]).toContain("H₂O");
      expect(q.options[3]).toContain("$a^2$");
    });

    it("preserves decimal/range values in match tables", () => {
      const stem = "सूची-I को सूची-II से सुमेलित कीजिए:\n| सूची-I | सूची-II |\n|---|---|\n| 2.5 | 1-10 |\n| 3.5 | 11-20 |";
      const mt = extractMatchTable(stem);
      expect(mt?.rows).toEqual([
        { left: "2.5", right: "1-10" },
        { left: "3.5", right: "11-20" },
      ]);
      expect(extractDataTable(stem)).toBeUndefined();
    });
  });

  describe("4. QuestionTable, formatStructuredQuestion & AIMessageRenderer", () => {
    it("renders tall KaTeX table with >15 rows without fixed-height row clipping", () => {
      const rows = Array.from({ length: 18 }, (_, i) => [`$${i + 1}$`, `$\\frac{${i + 1}}{${i + 2}}$`]);
      const html = renderToStaticMarkup(<QuestionTable table={{ headers: ["n", "Value"], rows }} />);
      expect(html).not.toContain("height:44px");
      expect(html).toContain("katex");
    });

    it("does not split markers inside tables or $...$ math in formatStructuredQuestion", () => {
      const pipeTable = "मान ज्ञात कीजिए:\n| x | 1 | 2 |\n|---|---|---|\n| f(x) | 2 | 4 |";
      expect(formatStructuredQuestion(pipeTable).isStructured).toBe(false);

      const inlineMathMarkers = "Evaluate $1. + 2. + 3.$ carefully";
      expect(formatStructuredQuestion(inlineMathMarkers).isStructured).toBe(false);
    });

    it("renders math inside bold text and markdown tables in AIMessageRenderer", () => {
      const md = "**Formula: $a^2 + b^2 = c^2$**\n\n| Term | Value |\n|---|---|\n| $x^2$ | $\\frac{1}{2}$ |";
      const html = renderToStaticMarkup(<AIMessageRenderer content={md} />);
      expect(html).toContain("katex");
      expect(html).toContain("<strong");
      expect(html).toContain("<td");
    });
  });

  describe("5. Low-level helpers", () => {
    it("prepareMathForKaTeX escapes bare % and converts tabular to array", () => {
      expect(prepareMathForKaTeX("25%")).toBe("25\\%");
      expect(prepareMathForKaTeX("25\\%")).toBe("25\\%");
      expect(prepareMathForKaTeX("\\begin{tabular}{cc}1&2\\end{tabular}")).toBe("\\begin{array}{cc}1&2\\end{array}");
    });

    it("stripHtmlPreservingMath and parseLatexTabular work cleanly", () => {
      expect(stripHtmlPreservingMath("<span>x<sup>2</sup> + y<sup>1/2</sup></span>")).toBe("x² + y$^{1/2}$");
      expect(parseLatexTabular("\\begin{tabular}{|c|c|}\\hline A & B \\\\ \\hline 1 & 2 \\\\ \\hline \\end{tabular}")).toEqual({
        headers: ["A", "B"],
        rows: [["1", "2"]],
      });
    });
  });
});
