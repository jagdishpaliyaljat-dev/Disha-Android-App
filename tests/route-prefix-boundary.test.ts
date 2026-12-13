// Regression (E2E audit P2): route resolution used bare startsWith
// prefixes, so typo paths like /pyqXYZ, /live-testing or /test-seriesXYZ
// silently resolved to tabs instead of 404. Segment-boundary matching
// must keep legit sub-paths working while typos fall through to not_found.
import { describe, it, expect } from "vitest";
import { resolvePathToNavigationState } from "../src/utils/routeNavigation";

describe("route prefix boundaries (P2 regression)", () => {
  it("typo paths with glued suffixes are 404", () => {
    for (const p of ["/pyqXYZ", "/pyq-foo", "/live-testing", "/live-testXYZ", "/test-seriesXYZ", "/seriesXYZ", "/mock-testsXYZ"]) {
      const s = resolvePathToNavigationState(p, new URLSearchParams());
      expect(s.isNotFound, p).toBe(true);
      expect(s.tab, p).toBe("not_found");
    }
  });

  it("legitimate roots and sub-paths still resolve", () => {
    expect(resolvePathToNavigationState("/pyq-vault", new URLSearchParams()).tab).toBe("pyq_vault");
    expect(resolvePathToNavigationState("/pyq-vault/ras", new URLSearchParams()).tab).toBe("pyq_vault");
    expect(resolvePathToNavigationState("/pyq", new URLSearchParams()).tab).toBe("pyq_vault");
    expect(resolvePathToNavigationState("/live-tests", new URLSearchParams()).tab).toBe("live_tests");
    expect(resolvePathToNavigationState("/live-tests/abc", new URLSearchParams()).tab).toBe("live_tests");
    expect(resolvePathToNavigationState("/test-series", new URLSearchParams()).tab).toBe("test_series");
    expect(resolvePathToNavigationState("/series", new URLSearchParams()).tab).toBe("test_series");
    expect(resolvePathToNavigationState("/exam/ras-pre", new URLSearchParams()).tab).toBe("pyq_vault");
    expect(resolvePathToNavigationState("/exam/ras-pre", new URLSearchParams()).examId).toBe("ras-pre");
    expect(resolvePathToNavigationState("/topics/geography", new URLSearchParams()).tab).toBe("topics");
  });
});
