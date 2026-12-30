// Regression (E2E audit P1-10 + P1-17):
//  - api/question-seo.js must filter soft-deleted questions from its MAIN
//    query (deleted_at=is.null), like the related query and sitemap do.
//  - Malformed percent-escapes (%ZZ in a crafted URL) must never throw
//    URIError in share-URL parsing / route decoding.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseShareUrl } from "../src/utils/shareService";
import { safeDecodeURIComponent } from "../src/utils/routeNavigation";

describe("question-seo deleted filter (P1-10)", () => {
  it("main question query excludes soft-deleted rows", () => {
    const src = readFileSync(join(process.cwd(), "api/question-seo.js"), "utf8");
    const mainQuery = src.split("\n").find((l) => l.includes("rest/v1/questions?select=") && l.includes("id=eq."));
    expect(mainQuery, "main question query line").toBeTruthy();
    expect(mainQuery).toContain("deleted_at=is.null");
    expect(mainQuery).toContain("verified.eq.true");
  });
});

describe("safe decoding of crafted URLs (P1-17)", () => {
  it("safeDecodeURIComponent returns the raw value instead of throwing on %ZZ", () => {
    expect(() => safeDecodeURIComponent("%ZZ")).not.toThrow();
    expect(safeDecodeURIComponent("%ZZ")).toBe("%ZZ");
    expect(safeDecodeURIComponent("hello%20world")).toBe("hello world");
  });

  it("parseShareUrl survives malformed escapes in both branches", () => {
    expect(() => parseShareUrl("/share/pyq/%ZZ", "")).not.toThrow();
    expect(parseShareUrl("/share/pyq/%ZZ", "")?.id).toBe("%ZZ");
    expect(() => parseShareUrl("/question/%E0%A4%A", "")).not.toThrow();
    expect(parseShareUrl("/share/pyq/q%201", "")?.id).toBe("q 1");
  });
});
