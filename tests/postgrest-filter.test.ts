import { describe, it, expect } from "vitest";
import { buildIlikeOrFilter, escapeIlikeTerm } from "../src/utils/postgrestFilter";

describe("escapeIlikeTerm", () => {
  it("trims surrounding whitespace", () => {
    expect(escapeIlikeTerm("  rahul  ")).toBe("rahul");
  });
  it("escapes LIKE wildcards % and _ as literals", () => {
    expect(escapeIlikeTerm("100%")).toBe("100\\%");
    expect(escapeIlikeTerm("a_b")).toBe("a\\_b");
  });
  it("escapes backslash itself first", () => {
    expect(escapeIlikeTerm("a\\b")).toBe("a\\\\b");
  });
  it("escapes double quotes for quoted PostgREST values", () => {
    expect(escapeIlikeTerm('a"b')).toBe('a\\"b');
  });
  it("preserves commas, parentheses and Hindi text literally", () => {
    expect(escapeIlikeTerm("a,b(c)")).toBe("a,b(c)");
    expect(escapeIlikeTerm("राहुल")).toBe("राहुल");
  });
});

describe("buildIlikeOrFilter", () => {
  it("builds quoted ilike clauses joined by commas", () => {
    expect(buildIlikeOrFilter(["email", "display_name"], "rahul")).toBe(
      'email.ilike."%rahul%",display_name.ilike."%rahul%"'
    );
  });
  it("keeps commas and parentheses inside quoted values instead of breaking the filter grammar", () => {
    expect(buildIlikeOrFilter(["email"], "a,b(c)")).toBe('email.ilike."%a,b(c)%"');
  });
  it("returns null for blank terms so callers skip .or() entirely", () => {
    expect(buildIlikeOrFilter(["email"], "")).toBeNull();
    expect(buildIlikeOrFilter(["email"], "   ")).toBeNull();
  });
  it("drops invalid column names and returns null when none remain", () => {
    expect(buildIlikeOrFilter(["email;DROP TABLE profiles", "full name", "email"], "x")).toBe(
      'email.ilike."%x%"'
    );
    expect(buildIlikeOrFilter(["bad-name"], "x")).toBeNull();
  });
  it("trims the term before building the pattern", () => {
    expect(buildIlikeOrFilter(["email"], "  a@b.com ")).toBe('email.ilike."%a@b.com%"');
  });
});
