// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createRoot, Root } from "react-dom/client";
import { act } from "react";
import { PyqPracticeScreen } from "../src/components/PyqPracticeScreen";

describe("PyqPracticeScreen", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("renders multi-exam repeated PYQ with Repeatedly Asked badge, 5 options (A-E), and expandable exams", () => {
    act(() => {
      root.render(<PyqPracticeScreen />);
    });

    expect(container.textContent).toContain(
      "पश्चिमी राजस्थान अथवा मरुस्थलीय क्षेत्र की सबसे लंबी नदी कौन-सी है?"
    );

    const multiContainer = container.querySelector('[data-testid="multi-exam-sources"]')!;
    expect(multiContainer.textContent).toContain("Repeatedly Asked");
    expect(multiContainer.textContent).toContain("RAS Pre 2018");
    expect(multiContainer.textContent).toContain("+2 more");

    const expandBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "+2 more"
    )!;
    act(() => {
      expandBtn.click();
    });
    expect(multiContainer.textContent).toContain("RSMSSB JE 2024");
    expect(multiContainer.textContent).toContain("REET Level-2 2022");

    expect(container.querySelector('[data-testid="pyq-option-A"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="pyq-option-D"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="pyq-option-E"]')?.textContent).toContain(
      "अनुत्तरित प्रश्न (Option E)"
    );
  });

  it("reveals book-style explanation card on View Solution and switches to single-exam PYQ cleanly", () => {
    act(() => {
      root.render(<PyqPracticeScreen />);
    });

    const optD = container.querySelector('[data-testid="pyq-option-D"]') as HTMLButtonElement;
    const cta = container.querySelector('[data-testid="pyq-primary-cta"]') as HTMLButtonElement;

    act(() => {
      optD.click();
    });
    act(() => {
      cta.click();
    });

    const explanation = container.querySelector('[data-testid="book-explanation-card"]')!;
    expect(explanation).toBeTruthy();
    expect(explanation.textContent).toContain("सही उत्तर: D) लूनी");
    expect(explanation.textContent).toContain("किताब जैसी व्याख्या");

    act(() => {
      cta.click();
    });
    const singleContainer = container.querySelector('[data-testid="single-exam-source"]')!;
    expect(singleContainer).toBeTruthy();
    expect(singleContainer.textContent).toContain("RSMSSB Lab Assistant 2019");
    expect(singleContainer.textContent).not.toContain("Repeatedly Asked");
    expect(singleContainer.textContent).not.toContain("only asked in this exam");
  });

  it("supports switching between Hindi and English seamlessly", () => {
    act(() => {
      root.render(<PyqPracticeScreen />);
    });

    const langBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("HI / EN")
    )!;
    act(() => {
      langBtn.click();
    });

    expect(container.textContent).toContain(
      "Which is the longest river in Western Rajasthan or the desert region?"
    );
    expect(container.querySelector('[data-testid="pyq-option-E"]')?.textContent).toContain(
      "Question not attempted (Option E)"
    );
  });
});
