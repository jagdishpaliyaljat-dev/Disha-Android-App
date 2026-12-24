import React from "react";
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ParsedQuestion } from "../src/components/ParsedQuestion";

describe("ParsedQuestion exam provenance badge", () => {
  it("renders long exam name, year pill, and shift inside a wrapping chip without detached parentheses", () => {
    const question = {
      text: "भारत सरकार अधिनियम 1919 के संबंध में निम्न में से कौन सी विशेषता सही नहीं है?",
      examHistory: [
        {
          examName: "Sr. Teacher Gr II Special Edu. Comp. Exam",
          year: 2015,
          shift: "G.K.",
          verified: true,
        },
      ],
    };

    const html = renderToStaticMarkup(
      <ParsedQuestion text={question.text} question={question} />
    );

    const chipMatches = html.match(/data-testid="exam-provenance-chip"/g) || [];
    expect(chipMatches).toHaveLength(1);

    // Exact metadata preserved
    expect(html).toContain("Sr. Teacher Gr II Special Edu. Comp. Exam");
    expect(html).toContain("2015");
    expect(html).toContain("(G.K.)");

    // Layout & typography fixes
    expect(html).toContain("flex-wrap");
    expect(html).toContain("min-w-0");
    expect(html).toContain("break-words");
    expect(html).toContain("py-0.5");
    expect(html).toContain("tabular-nums");
    expect(html).toContain("leading-relaxed");

    // Regressions removed
    expect(html).not.toContain("py-0.2");
    expect(html).not.toContain("<span>(</span>");
    expect(html).not.toContain("<span>)</span>");
  });

  it("omits shift span when shift is absent", () => {
    const question = {
      text: "हवामहल कहाँ स्थित है?",
      examHistory: [{ examName: "RPSC RAS Pre", year: 2021, verified: true }],
    };

    const html = renderToStaticMarkup(
      <ParsedQuestion text={question.text} question={question} />
    );

    expect(html).toContain("RPSC RAS Pre");
    expect(html).toContain("2021");
    expect(html).not.toContain("()");
    expect(html).not.toContain("<span>(</span>");
    expect(html).not.toContain("<span>)</span>");
  });

  it("renders 3 chips and a +1 more toggle for 4 verified exams without stray commas or ellipsis", () => {
    const question = {
      text: "राजस्थान की सबसे लंबी नदी कौन सी है?",
      examHistory: [
        { examName: "RPSC RAS Pre", year: 2018, verified: true },
        { examName: "RSMSSB Patwar", year: 2021, verified: true },
        { examName: "CET Graduation", year: 2023, verified: true },
        { examName: "Police Constable", year: 2024, verified: true },
      ],
    };

    const html = renderToStaticMarkup(
      <ParsedQuestion text={question.text} question={question} />
    );

    const chipMatches = html.match(/data-testid="exam-provenance-chip"/g) || [];
    expect(chipMatches).toHaveLength(3);
    expect(html).toContain("RPSC RAS Pre");
    expect(html).toContain("RSMSSB Patwar");
    expect(html).toContain("CET Graduation");
    expect(html).not.toContain("Police Constable");
    expect(html).toContain("+1 more");
    expect(html).not.toContain("<span>,</span>");
    expect(html).not.toContain("<span>...</span>");
  });

  it("renders distinct shifts for the same exam across different years cleanly", () => {
    const question = {
      text: "कालीबंगा सभ्यता किस नदी के किनारे स्थित थी?",
      examHistory: [
        { examName: "RSMSSB Patwar", year: 2021, shift: "Shift 1", verified: true },
        { examName: "RSMSSB Patwar", year: 2022, shift: "Shift 2", verified: true },
      ],
    };

    const html = renderToStaticMarkup(
      <ParsedQuestion text={question.text} question={question} />
    );

    const chipMatches = html.match(/data-testid="exam-provenance-chip"/g) || [];
    expect(chipMatches).toHaveLength(2);
    expect(html).toContain("(Shift 1)");
    expect(html).toContain("(Shift 2)");
  });

  it("renders Official PYQ fallback without outer parentheses", () => {
    const question = {
      text: "राजस्थान का राज्य वृक्ष कौन सा है?",
      isPYQ: true,
      examHistory: [],
    };

    const html = renderToStaticMarkup(
      <ParsedQuestion text={question.text} question={question} />
    );

    expect(html).toContain('data-testid="exam-provenance-fallback"');
    expect(html).toContain("Official PYQ");
    expect(html).not.toContain("(Official PYQ)");
  });

  it("renders no provenance badge for non-PYQ practice questions", () => {
    const question = {
      text: "सामान्य अभ्यास प्रश्न?",
      isPYQ: false,
      examHistory: [],
    };

    const html = renderToStaticMarkup(
      <ParsedQuestion text={question.text} question={question} />
    );

    expect(html).not.toContain('data-testid="exam-provenance-chip"');
    expect(html).not.toContain('data-testid="exam-provenance-fallback"');
    expect(html).not.toContain("Official PYQ");
  });

  it("preserves Devanagari Hindi exam names with leading-relaxed", () => {
    const question = {
      text: "प्रजामंडल आंदोलन का नेतृत्व किसने किया था?",
      examHistory: [{ examName: "पटवार भर्ती परीक्षा", year: 2021, verified: true }],
    };

    const html = renderToStaticMarkup(
      <ParsedQuestion text={question.text} question={question} />
    );

    expect(html).toContain('data-testid="exam-provenance-chip"');
    expect(html).toContain("पटवार भर्ती परीक्षा");
    expect(html).toContain("2021");
    expect(html).toContain("leading-relaxed");
  });
});
