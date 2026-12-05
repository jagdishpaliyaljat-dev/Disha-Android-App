// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { parseHtmlMCQs, getSampleHtmlMCQs } from "../src/utils/htmlMcqParser";

const SAMPLE_CLASSPLUS_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>A06 RAS Pre परीक्षा 02 फरवरी 2025 | Test</title>
</head>
<body>
  <div id="questions-container"></div>
  <ul class="instructions-list">
    <li>This test contains 2 multiple choice questions across 1 section(s).</li>
    <li>You can navigate between questions using the Previous/Next buttons.</li>
  </ul>
  <script>
    const questions = [
      {
        "id": "q1",
        "question": "<p><span><b>\\u092e\\u093e\\u0930\\u0935\\u093e\\u0921\\u093c\\n \\u0915\\u0947 \\u0930\\u093e\\u0935 \\u091a\\u0942\\u0923\\u094d\\u0921\\u093e</b></span>&nbsp;</p><p>A. \\u0915\\u0925\\u0928 1</p><p>B. \\u0915\\u0925\\u0928 2</p>",
        "solution_text": "<p><br></p>",
        "section_idx": 0,
        "option_1": "<p>\\u0915\\u0947\\u0935\\u0932 A \\u0938\\u0924\\u094d\\u092f \\u0939\\u0948\\u0964&nbsp;</p>",
        "option_2": "<p>\\u0915\\u0947\\u0935\\u0932 B \\u0938\\u0924\\u094d\\u092f \\u0939\\u0948\\u0964&nbsp;</p>",
        "option_3": "<p>A \\u0914\\u0930 B \\u0926\\u094b\\u0928\\u094b\\u0902 \\u0938\\u0924\\u094d\\u092f \\u0939\\u0948\\u0902\\u0964</p>",
        "option_4": "<p>\\u0928 \\u0924\\u094b A \\u0914\\u0930 \\u0928 \\u0939\\u0940 B \\u0938\\u0924\\u094d\\u092f \\u0939\\u0948\\u0964</p>",
        "answer": "1"
      },
      {
        "id": "q2",
        "question": "<p>Match List-I with List-II:</p><table><tbody><tr><td>List-I</td><td>List-II</td></tr><tr><td>A. Kishangarh</td><td>i. Nihalchand</td></tr></tbody></table><script>alert('xss')</script>",
        "solution_text": "<p>Explanation: Kishangarh style is famous for Nihalchand.</p>",
        "section_idx": 0,
        "option_1": "<p>A-i</p>",
        "option_2": "<p>A-ii</p>",
        "option_3": "<p>A-iii</p>",
        "option_4": "<p>A-iv</p>",
        "answer": "1"
      }
    ];
    const sections = [
      {
        "id": "s1",
        "name": "\\u0907\\u0924\\u093f\\u0939\\u093e\\u0938, \\u0915\\u0932\\u093e \\u090f\\u0935\\u0902 \\u0938\\u0902\\u0938\\u094d\\u0915\\u0943\\u0924\\u093f (\\u0930\\u093e\\u091c\\u0938\\u094d\\u0925\\u093e\\u0928)",
        "question_count": 2
      }
    ];
  </script>
</body>
</html>`;

describe("parseHtmlMCQs", () => {
  it("parses embedded Classplus-style <script> JSON questions and decodes Unicode/HTML", () => {
    const result = parseHtmlMCQs(SAMPLE_CLASSPLUS_HTML);

    expect(result.summary.totalDetected).toBe(2);
    expect(result.summary.validCount).toBe(2);
    expect(result.summary.invalidCount).toBe(0);
    expect(result.globalMetadata.subject).toBe("इतिहास, कला एवं संस्कृति (राजस्थान)");
    expect(result.globalMetadata.paperTitle).toContain("A06 RAS Pre परीक्षा 02 फरवरी 2025");

    const q1 = result.questions[0];
    expect(q1.questionText).toContain("मारवाड़ के राव चूण्डा");
    expect(q1.questionText).not.toContain("\\u092e");
    expect(q1.questionText).not.toContain("\u00a0");
    expect(q1.options).toEqual([
      "केवल A सत्य है।",
      "केवल B सत्य है।",
      "A और B दोनों सत्य हैं।",
      "न तो A और न ही B सत्य है।",
    ]);
    expect(q1.correctIndex).toBe(0);
    expect(q1.explanation).toBeUndefined();

    const q2 = result.questions[1];
    expect(q2.questionText).toContain("Match List-I with List-II:");
    expect(q2.questionText).not.toContain("alert");
    expect(q2.table?.rows).toEqual([
      ["List-I", "List-II"],
      ["A. Kishangarh", "i. Nihalchand"],
    ]);
    expect(q2.explanation).toBe("Kishangarh style is famous for Nihalchand.");
  });

  it("parses the uploaded RAS Pre HTML file completely when present", () => {
    const uploadedPath =
      "/data/user/0/ai.antigem/files/home/.antigem/uploads/a417d2324f244c85/A06_RAS_Pre_परीक्षा_02_फरवरी_2025_इतिहास_कला_एवं_संस्कृति_र.html";
    if (!fs.existsSync(uploadedPath)) return;

    const rawHtml = fs.readFileSync(uploadedPath, "utf8");
    const result = parseHtmlMCQs(rawHtml);

    expect(result.summary.totalDetected).toBe(14);
    expect(result.summary.validCount).toBe(14);
    expect(result.summary.invalidCount).toBe(0);
    expect(result.globalMetadata.subject).toBe("इतिहास, कला एवं संस्कृति (राजस्थान)");
    expect(result.questions[0].questionText).toContain("मारवाड़ के राव चूण्डा");
    expect(result.questions[0].correctIndex).toBe(0);
    expect(result.questions[9].table?.rows?.length).toBeGreaterThanOrEqual(4);
    expect(result.questions[9].correctIndex).toBe(1);
  });

  it("continues to parse standard DOM-based sample HTML without regression", () => {
    const result = parseHtmlMCQs(getSampleHtmlMCQs());
    expect(result.summary.totalDetected).toBeGreaterThanOrEqual(2);
    expect(result.summary.validCount).toBe(result.summary.totalDetected);
  });
});
