// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PricingPage } from "../src/components/PricingPage";

describe("PricingPage SEO & VIP Flag Alignment", () => {
  it("renders 100% Free (₹0) by default without legacy paid prices or VIP CTA", () => {
    const html = renderToStaticMarkup(
      <PricingPage
        onNavigateHome={vi.fn()}
        onStartPracticing={vi.fn()}
        onOpenPremium={vi.fn()}
      />
    );

    expect(html).toContain("100% Free (₹0)");
    expect(html).toContain("Full Platform Access (100% Free)");
    expect(html).toContain("Paid VIP subscriptions are disabled");
    expect(html).not.toMatch(/₹1\b|₹10\b|₹29\b|₹59\b|₹149\b|₹249\b/);
    expect(html).not.toContain("Unlock Disha VIP");
  });

  it("renders dynamic VIP plans when vipEnabled is true", () => {
    const html = renderToStaticMarkup(
      <PricingPage
        onNavigateHome={vi.fn()}
        onStartPracticing={vi.fn()}
        onOpenPremium={vi.fn()}
        vipEnabled={true}
      />
    );

    expect(html).toContain("DishaPYQ Plans &amp; Pricing (₹0 Free to ₹249 Lifetime)");
    expect(html).toContain("Unlock Disha VIP");
    expect(html).toContain("Lifetime VIP Pass");
    expect(html).toContain("₹249");
  });
});
